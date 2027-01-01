import type { Access } from "./app";
import type { NostrVia } from "./nostr";
import type { Outcome, Reason } from "./outcome";
import type { Currency, Id, Language, Photo, PhotoProblem, PickedPhoto, Seconds } from "./shared";

export type Me = {
  /** Used only when I show myself to somebody. */
  readonly name: string | null;
  readonly photo: Photo | null;
  readonly phones: readonly MyPhone[];
  readonly nostr: { readonly npub: string; readonly via: NostrVia; readonly isReachable: boolean; readonly isElsewhere: boolean } | null;
};

/** `isMain`: the one that a reveal sends. `verified` turns false when a verification ran out. */
export type MyPhone = { readonly id: Id; readonly number: string; readonly verified: boolean; readonly isMain: boolean };

export const NOTICE_TYPES = ["friends", "requests", "messages", "trades", "reveals", "offers", "ending"] as const;
export type NoticeType = (typeof NOTICE_TYPES)[number];

export type Notifications = {
  readonly access: Access;
  /** The main switch. Always false when the system says no. */
  readonly isOn: boolean;
  readonly types: Record<NoticeType, boolean>;
  /** iPhone: hours late while the app is closed. */
  readonly canBeLate: boolean;
};

/** What wakes the closed app. */
export type Distributor = { readonly id: string; readonly name: string };
export const isGoogleOrApple = ({ id }: Distributor): boolean => id === "google" || id === "apple";

export type Waking = {
  /** Installed apps that can do it, such as Sunup, and Google or Apple where this build can use them. */
  readonly distributors: readonly Distributor[];
  /** Null: only the system, from time to time. */
  readonly chosen: string | null;
  /** When one of them last did it. */
  readonly lastWake: Seconds | null;
};

export const APPEARANCES = ["system", "light", "dark"] as const;
export const CURRENCIES: readonly Currency[] = ["CZK", "EUR", "USD"];
export const LANGUAGES = ["system", "en", "cs", "sk"] as const satisfies readonly ("system" | Language)[];

export type Preferences = {
  readonly appearance: (typeof APPEARANCES)[number];
  readonly currency: Currency;
  readonly language: (typeof LANGUAGES)[number];
};

export type About = {
  readonly version: string;
};

export type AccountModel = {
  useMe(): Me;
  /** Empty removes it. */
  setName(name: string): Outcome<Reason<"too long">>;
  setPhoto(photo: PickedPhoto | null): Promise<Outcome<Reason<PhotoProblem>>>;
  setMainPhone(id: Id): void;
  removePhone(id: Id): void;

  /** True once somebody said that the recovery key is saved. */
  useBackedUp(): boolean;
  /** Whoever has it has the account. Null without an account. */
  useRecoveryKey(): string | null;
  markBackedUp(): void;

  useNotifications(): Notifications;
  /** Turning on asks the system when it was never asked. */
  setNotifications(on: boolean): Promise<Outcome<Reason<"denied">>>;
  setNoticeType(type: NoticeType, on: boolean): void;

  /** Null where nothing but the system can do it. */
  useWaking(): Waking | null;
  setWaking(distributor: string | null): void;
  /** Sends a push to this phone. */
  tryWaking(): Promise<Outcome<Reason<"nothing arrived">>>;

  usePreferences(): Preferences;
  setPreferences(changes: Partial<Preferences>): void;

  useAbout(): About;
  /** Text without personal data, ready to share. */
  exportDiagnostics(): Promise<Outcome<Reason<"failed">, string>>;
  /**
   * Removes the account from this device only. `not synced`: something is not sent yet, or not on a sync server.
   * Ask, then call it with `anyway`, and that is lost.
   */
  logOut(options?: { readonly anyway: boolean }): Promise<Outcome<Reason<"not synced">>>;
  /**
   * Ends the offers, leaves the clubs and removes everything here. `offers not ended`: no server took the last message.
   * `number not withdrawn`: some server goes on showing that my number or npub is on Vextr.
   * Ask, then call it with `anyway`, and the offers stay visible until they expire, at most 28 days.
   */
  deleteAccount(options?: { readonly anyway: boolean }): Promise<Outcome<Reason<"offers not ended" | "number not withdrawn">>>;
};
