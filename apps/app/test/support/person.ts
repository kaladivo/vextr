import { mock } from "bun:test";
import type { Config } from "@/engine/config";
import type { AddressBook, Device } from "@/engine/device/device";
import { createMemoryCloud, type MemoryCloud } from "./memory";
import type { Notice } from "@/model/app";
import type { Phone } from "./push";
import type { Model } from "@/model/model";
import type { Country } from "@/model/phone";

// Hooks become plain functions that return the current value.
mock.module("react", () => ({
  useSyncExternalStore: (_: unknown, read: () => unknown) => read(),
  useEffect: (run: () => void) => run(),
  useLayoutEffect: (run: () => void) => run(),
}));
const { createModel } = await import("@/engine/model");

/** A picture of nothing. The device in this test does not look at it. */
export const PICTURE = { uri: "file://picture.jpg", width: 800, height: 600 };

export type Person = Model & {
  readonly device: Device;
  readonly shown: readonly Notice[];
  /** Shown by the phone at this time, whether the app runs or not. */
  readonly planned: ReadonlyMap<string, { readonly notice: Notice; readonly at: number }>;
  /** The same account on another device with the same cloud. */
  readonly cloud: MemoryCloud;
  readonly secrets: Map<string, string>;
  setActive(isActive: boolean): void;
  /** The system wakes the app that nobody looks at. */
  wake(): Promise<void>;
};

type Options = {
  readonly cloud?: MemoryCloud;
  readonly contacts?: AddressBook["people"];
  /** Of the device, to start the app again with what it had. */
  readonly secrets?: Map<string, string>;
  readonly local?: Parameters<MemoryCloud["open"]>[0];
  /** Parts of the device that work in another way. */
  readonly overrides?: Partial<Device>;
  /** What wakes this phone. */
  readonly push?: Phone;
  /** Started by the system, so nobody looks at it. */
  readonly isActive?: boolean;
};

export function createPerson(config: Config, { cloud = createMemoryCloud(), contacts, secrets = new Map(), local = new Map(), overrides = {}, push, isActive: isOpened = true }: Options = {}): Person {
  const shown: Notice[] = [];
  const planned = new Map<string, { readonly notice: Notice; readonly at: number }>();
  const pictures = new Map<string, string>();
  let isActive = isOpened;
  let wake = async () => {};
  const listeners: ((isActive: boolean) => void)[] = [];
  const device: Device = {
    version: "test",
    secrets: {
      read: async (name) => secrets.get(name) ?? null,
      write: async (name, value) => void secrets.set(name, value),
      remove: async (name) => void secrets.delete(name),
    },
    openDatabase: async () => cloud.open(local),
    claim: async () => true,
    restart() {},
    openSettings() {},
    openLink() {},
    region: "CZ",
    languages: ["cs"],
    linkLanguage: "system",
    isActive: () => isActive,
    onActive: (listener) => void listeners.push(listener),
    sleepsInBackground: false,
    isOffline: () => false,
    contacts: contacts ? { access: async () => "allowed", read: async () => ({ limited: false, people: contacts }), choose: async () => {} } : null,
    camera: { access: async () => "not asked", ask: async () => "allowed" },
    notifications: {
      access: async () => "allowed",
      ask: async () => "allowed",
      show: (_, __, notice) => void shown.push(notice),
      plan: (id, next) => void (next ? planned.set(id, next) : planned.delete(id)),
      clear() {
        shown.splice(0);
        planned.clear();
      },
      onOpened() {},
      canBeLate: false,
    },
    photos: {
      clean: async ({ uri, width, height }) =>
        uri === PICTURE.uri ? { bytes: crypto.getRandomValues(new Uint8Array(5000)), mimeType: "image/jpeg", width, height, blurhash: null } : null,
      keep(name, bytes) {
        pictures.set(name, `memory:${name}:${bytes.length}`);
        return pictures.get(name) ?? "";
      },
      find: (name) => pictures.get(name) ?? null,
      forget: (name) => void pictures.delete(name),
      clear: () => pictures.clear(),
    },
    addToCalendar: async () => "added",
    push: push ?? null,
    showsLetters: false,
    runInBackground(work) {
      wake = work;
      push?.onWake(work);
    },
    ...overrides,
  };
  const model = createModel(config, device);
  model.app.setNoticeText(() => ({ title: "", body: "" }));
  return {
    ...model,
    device,
    shown,
    planned,
    cloud,
    secrets,
    setActive(next) {
      isActive = next;
      for (const listener of listeners) listener(next);
    },
    wake: () => wake(),
  };
}

/** Waits until `read` gives something, and returns it. */
export async function eventually<T>(read: () => T | null | undefined | false, what: string, timeout = 8000): Promise<T> {
  const end = Date.now() + timeout;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > end) throw new Error(`Never happened: ${what}`);
    await Bun.sleep(20);
  }
}

export async function lookAround(person: Person): Promise<void> {
  await eventually(() => person.session.useSession().state === "none", "no account");
  person.session.lookAround();
  await eventually(() => person.session.useSession().state === "rules", "the rules");
  person.session.agreeToRules();
  await eventually(() => person.session.useSession().state === "ready", "an account");
}

export function recoveryKeyOf(person: Person): string {
  const recoveryKey = person.account.useRecoveryKey();
  if (!recoveryKey) throw new Error("No recovery key");
  return recoveryKey;
}

/** The app starts again on a device that kept `local`, or on another one. `cloud` is what that device has synced. */
export async function reopen(person: Person, config: Config, { local = new Map(), cloud = person.cloud, ...rest }: Omit<Options, "secrets"> = {}): Promise<Person> {
  const again = createPerson(config, { cloud, secrets: person.secrets, local, ...rest });
  const stage = () => again.session.useSession();
  await eventually(() => {
    const now = stage();
    return now.state === "ready" || (now.state === "restoring" && now.step.type !== "searching");
  }, "the start");
  if (stage().state === "restoring") again.session.finishRestore();
  await eventually(() => stage().state === "ready", "the account");
  return again;
}

export async function confirmPhone({ phone }: Person, number: string, country: Country = "CZ"): Promise<void> {
  const checked = await phone.checkNumber(country, number);
  if (!checked.ok) throw new Error(checked.reason);
  phone.sendCode(checked.value);
  await eventually(() => phone.useVerification().step === "code", "a code");
  phone.confirmCode("000000");
  await eventually(() => phone.useVerification().step === "verified", "a verified number");
}

/** Confirms the number, takes over all contacts and looks them up. */
export async function bringPhone(person: Person, number: string, contacts: string, country?: Country): Promise<void> {
  const { phone } = person;
  await confirmPhone(person, number, country);
  const typed = await phone.typeContacts(contacts);
  if (!typed.ok) throw new Error(typed.reason);
  phone.startLookup();
  await eventually(() => phone.useLookup().state === "finished", "a lookup");
}
