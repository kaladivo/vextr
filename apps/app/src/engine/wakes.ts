import { utf8ToBytes } from "@noble/hashes/utils.js";
import { computed, effect, signal, type ReadonlySignal } from "@preact/signals-core";
import { DAY, HOUR, unixNow, type Hex, type KeyPair } from "@vextr/core";
import { registerWake, sealLetter, secretKeySigner, ServerError } from "@vextr/service-client";
import type { ExpoAddress, PushAddress } from "@vextr/unified-push";
import { sorted } from "@/model/list";
import { newestAt, type ChatsState } from "./chatsState";
import type { Device } from "./device/device";
import type { Intake } from "./intake";
import type { Notices } from "./notices";
import type { OffersState } from "./offersState";
import { createLoop, remember, share, until, view } from "./reactive";
import { languageOf, preferencesOf } from "./settings";
import type { State } from "./state";

/** One address for all chats. Each inbox has its own, so that the push service gets no list of my numbers. */
const CHATS = "chats";
const MAX_OFFERS = 20;
const MAX_CHATS = 20;
/** A chat without a new message for so long wakes nobody. */
const CHAT_REST = 14 * DAY;
/** The push service forgets after 15 days. */
const REGISTER_EVERY = 3 * DAY;
const TRY_TIMEOUT = 15_000;
/** Google often refuses the first address of a Chrome that never had one, and Chrome asks again only 20 to 30 seconds later. */
const BROWSER_TIMEOUT = 60_000;
/** The push service lets an address rest for 20 seconds after a push. */
const ARRIVAL_TIMEOUT = 30_000;

type Address = PushAddress | ExpoAddress;
type Wanted = { readonly key: KeyPair; readonly address: Address; readonly channel: string };

/** Has this phone woken when something arrives for one of my keys. The app works the same when all of this fails. */
export function createWakes(
  state: State,
  { mine }: OffersState,
  { chats }: ChatsState,
  { inboxes }: Intake,
  notices: Notices,
  { clockError }: { readonly clockError: ReadonlySignal<number | null> },
  { push, showsLetters, onActive, languages }: Device,
) {
  const { settings, keys, tables, minute, config } = state;
  const stored = () => settings.local.get("push") ?? { distributor: null, registered: {} };
  const distributor = computed(() => stored().distributor);

  const installed = signal<readonly { readonly id: string; readonly name: string }[]>([]);
  const addresses = signal<Readonly<Record<string, Address>>>({});
  const lastWake = signal<number | null>(null);
  /** The phone does not tell all of it. */
  function look() {
    if (!push) return;
    installed.value = share(installed.peek(), push.distributors());
    addresses.value = share(addresses.peek(), push.addresses());
    lastWake.value = push.lastWake();
  }
  push?.onAddresses(look);
  onActive((isActive) => {
    if (isActive) look();
  });

  function chatKeys(): readonly KeyPair[] {
    const offers = [...mine.value.values()].flatMap(({ offer }) => (offer.status !== "ended" && offer.expiresAt > minute.value ? [offer] : []));
    const talking = [...chats.value.values()].flatMap((chat) => {
      const at = newestAt(chat);
      return chat.row.blocked || at < minute.value - CHAT_REST ? [] : [{ me: chat.me, at }];
    });
    return [
      ...sorted(offers, (a, b) => b.publishedAt - a.publishedAt).slice(0, MAX_OFFERS).map(({ id }) => keys.offer(id)),
      ...sorted(talking, (a, b) => b.at - a.at).slice(0, MAX_CHATS).map(({ me }) => me),
    ];
  }
  const channels = view((): readonly { readonly name: string; readonly keys: readonly KeyPair[] }[] => {
    if (!distributor.value) return [];
    // Friends and their offers would be a notice without a reason. Subscribed even without chats, to see that it works.
    if (showsLetters) return notices.chosen().isOn ? [{ name: CHATS, keys: notices.wantsChats() ? chatKeys() : [] }] : [];
    const friends = inboxes.value.map(({ key }) => ({ name: key.pk, keys: [key] }));
    const own = notices.wantsChats() ? chatKeys() : [];
    return own.length > 0 ? [...friends, { name: CHATS, keys: own }] : friends;
  });
  const names = view(() => channels.value.map(({ name }) => name));

  /** What the push service should know, by key and address. */
  const wanted = computed(
    () =>
      new Map<string, Wanted>(
        channels.value.flatMap(({ name, keys: own }) => {
          const address = addresses.value[name];
          return address ? own.map((key) => [`${key.pk} ${address.url}`, { key, address, channel: name }] as const) : [];
        }),
      ),
  );

  /** Also of what is over, because only its key can end it. */
  function keyOf(pubkey: Hex): KeyPair | undefined {
    const identities = [...tables.identity.rows().values()].map(({ identifier }) => identifier);
    const all = [
      ...(["qr", ...identities] as const).map(keys.discovery),
      ...[...mine.peek().keys()].map(keys.offer),
      ...[...chats.peek().values()].map(({ me }) => me),
    ];
    return all.find(({ pk }) => pk === pubkey);
  }

  const letterText = () => (showsLetters && notices.textOf({ type: "something new" })?.title) || "wake";
  const sealedFor = remember((address: PushAddress) => sealLetter(letterText(), address));
  /** An iPhone may show a fixed text for chats, if the push service sends one. */
  const nameOf = ({ platform }: ExpoAddress, channel: string) =>
    platform === "ios" && channel === CHATS ? `ios:${languageOf(preferencesOf(settings.shared.get("preferences")), languages)}` : platform;
  const letterFor = ({ address, channel }: Wanted) => ("platform" in address ? utf8ToBytes(nameOf(address, channel)) : sealedFor(address));
  const tell = (key: KeyPair, url: string, letter: Uint8Array | null, isNow?: boolean) =>
    registerWake(config.pushService, { url, letter, isNow }, secretKeySigner(key.sk), unixNow() + (clockError.peek() ?? 0));
  /** Only the push service can send something through Expo. */
  async function send(one: Wanted): Promise<boolean> {
    const { key, address } = one;
    if (!("platform" in address)) return post(address.url, sealedFor(address));
    return tell(key, address.url, letterFor(one), true).then(() => true, () => false);
  }

  function note(id: string, at: number | null) {
    const { [id]: _before, ...registered } = stored().registered;
    settings.local.set("push", { ...stored(), registered: at === null ? registered : { ...registered, [id]: at } });
  }

  /** False when the push service refused something. The rest goes on, because an address can be of no use to it. */
  async function register(): Promise<boolean> {
    const current = wanted.peek();
    let isDone = true;
    for (const [id, one] of current) {
      // Also again when the clock was ahead at that time.
      if (Math.abs(unixNow() - (stored().registered[id] ?? 0)) < REGISTER_EVERY) continue;
      try {
        await tell(one.key, one.address.url, letterFor(one));
        note(id, unixNow());
      } catch (error) {
        if (!(error instanceof ServerError)) throw error;
        isDone = false;
      }
    }
    for (const id of Object.keys(stored().registered)) {
      const [pubkey = "", url = ""] = id.split(" ");
      const key = current.has(id) ? undefined : keyOf(pubkey);
      if (key) await tell(key, url, null);
      if (!current.has(id)) note(id, null);
    }
    return isDone;
  }

  /** A run in the background waits for the first try, and not for a push service that is away. */
  const isBusy = signal(false);
  let hasFailed = false;
  const loop = createLoop(async () => {
    isBusy.value = !hasFailed;
    hasFailed = !(await register().catch(() => false));
    isBusy.value = false;
    return !hasFailed;
  });
  const hour = computed(() => Math.floor(minute.value / HOUR));

  return {
    waking: view(() => {
      const isInstalled = installed.value.some(({ id }) => id === distributor.value);
      return push && { distributors: installed.value, chosen: isInstalled ? distributor.value : null, lastWake: lastWake.value };
    }),
    isBusy,
    /** The push service was told to forget everything. */
    isEnded: computed(() => Object.keys(stored().registered).length === 0),
    look,
    choose: (next: string | null) => settings.local.set("push", { ...stored(), distributor: next }),
    /**
     * Sends a push to this phone, if possible past the push service, which has to know its address for the real ones. A
     * browser cannot do that, so there an address is enough.
     */
    async try(): Promise<boolean> {
      const startedAt = unixNow();
      const hasAddress = () => Object.keys(addresses.value).length > 0;
      if (showsLetters) {
        const isSettled = signal(false);
        void push?.settled?.().then(() => (isSettled.value = true));
        await until(() => hasAddress() || isSettled.value, BROWSER_TIMEOUT);
        return hasAddress();
      }
      // Google and Apple give no address while the phone is offline, and do not try again by themselves.
      push?.use(distributor.peek());
      await until(hasAddress, TRY_TIMEOUT);
      const [one] = wanted.peek().values();
      const isKnown = await until(() => Object.keys(stored().registered).length > 0, TRY_TIMEOUT);
      if (!isKnown || !one || !(await send(one))) return false;
      return until(() => (lastWake.value ?? 0) >= startedAt, ARRIVAL_TIMEOUT);
    },
    start() {
      if (!push) return () => {};
      const stopChannels = effect(() => {
        push.use(distributor.value);
        push.register(names.value);
        look();
      });
      const stopRegistering = effect(() => {
        void [wanted.value, hour.value, clockError.value];
        loop.wake();
      });
      return () => {
        stopChannels();
        stopRegistering();
      };
    },
    stop: loop.stop,
    /** Without an account nothing may wake this phone. */
    forget: () => push?.use(null),
  };
}
export type Wakes = ReturnType<typeof createWakes>;

async function post(url: string, letter: Uint8Array): Promise<boolean> {
  const headers = { "Content-Encoding": "aes128gcm", TTL: "60", Urgency: "high" };
  const request = { method: "POST", headers, body: new Uint8Array(letter), signal: AbortSignal.timeout(TRY_TIMEOUT) };
  const answer = await fetch(url, request).catch(() => null);
  return answer?.ok ?? false;
}
