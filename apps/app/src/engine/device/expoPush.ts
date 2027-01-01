import { googlePush, unifiedPush, type UnifiedPush } from "@vextr/unified-push";
import { randomUUID } from "expo-crypto";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";
import { SECRET } from "./keychain";

const TASK = "vextr-push";
const STORED = "vextr.push";

type Stored = {
  readonly token: string | null;
  /** By channel. Random, so that a push shows neither a key nor what it is about. */
  readonly names: Readonly<Record<string, string>>;
  /** Only on iOS. On Android the native module knows it. */
  readonly lastWake: number | null;
};

const read = () => JSON.parse(SecureStore.getItem(STORED, SECRET) ?? "null") as Stored | null;
const change = (changed: Partial<Stored>) =>
  SecureStore.setItem(STORED, JSON.stringify({ token: null, names: {}, lastWake: null, ...read(), ...changed }), SECRET);

/**
 * Google or Apple as one more distributor, both through Expo. They have one token for the whole phone. The system has to
 * know the task before the bundle has run, so call this at once.
 */
export function createExpoPush(projectId: string, runNow: () => Promise<void>): UnifiedPush {
  const platform = Platform.OS === "ios" ? "ios" : "android";
  const service = platform === "ios" ? { id: "apple", name: "Apple" } : { id: "google", name: "Google" };
  let isChosen = false;
  let tell = () => {};
  /** Only on iOS, which runs the app right then. */
  let woken: readonly string[] = [];

  TaskManager.defineTask<Notifications.NotificationTaskPayload>(TASK, async ({ data: payload }) => {
    // Android also runs this after a tap on a notification.
    if (!("data" in payload)) return;
    const { wake } = JSON.parse(payload.data.dataString ?? "{}") as { readonly wake?: string };
    const channel = Object.entries(read()?.names ?? {}).find(([, name]) => name === wake)?.[0];
    if (!channel) return;
    // Nothing keeps the app alive after the push of Google, so a job has to do the work.
    if (googlePush) return googlePush.onPush(channel);
    woken = [...woken, channel];
    change({ lastWake: Math.floor(Date.now() / 1000) });
    await runNow();
  });

  async function update() {
    if (isChosen) {
      await Notifications.registerTaskAsync(TASK);
      if (read()?.token) return;
      const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
      change({ token });
      tell();
    } else if (read()) {
      // Whoever chooses it again in the meantime needs a new one.
      change({ token: null });
      await Notifications.setAutoServerRegistrationEnabledAsync(false);
      await Notifications.unregisterForNotificationsAsync();
      if (!isChosen) await SecureStore.deleteItemAsync(STORED, SECRET);
      await Notifications.unregisterTaskAsync(TASK);
    }
  }
  let last: Promise<void> = Promise.resolve();

  return {
    distributors: () => [...(googlePush?.isAvailable() === false ? [] : [service]), ...(unifiedPush?.distributors() ?? [])],
    use(distributor) {
      isChosen = distributor === service.id;
      unifiedPush?.use(isChosen ? null : distributor);
      // What failed is tried again with the next change, start or "Try it".
      last = last.then(update).catch(() => {});
    },
    register(channels) {
      if (!isChosen) return unifiedPush?.register(channels);
      const names = read()?.names ?? {};
      change({ names: Object.fromEntries(channels.map((channel) => [channel, names[channel] ?? randomUUID()])) });
    },
    addresses() {
      if (!isChosen) return unifiedPush?.addresses() ?? {};
      const { token, names } = read() ?? {};
      if (!token) return {};
      return Object.fromEntries(Object.entries(names ?? {}).map(([channel, name]) => [channel, { url: `expo:${token}/${name}`, platform }]));
    },
    onAddresses(listener) {
      tell = listener;
      unifiedPush?.onAddresses(listener);
    },
    lastWake: () => (unifiedPush ? unifiedPush.lastWake() : (read()?.lastWake ?? null)),
    woken: () => unifiedPush?.woken() ?? woken,
    forgetWoken() {
      unifiedPush?.forgetWoken();
      woken = [];
    },
  };
}
