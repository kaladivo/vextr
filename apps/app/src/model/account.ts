import type { Access } from "./app";
import type { NostrVia } from "./nostr";
import type { Outcome, Reason } from "./outcome";
import type { Currency, Id, Language, Photo, PhotoProblem, PickedPhoto } from "./shared";

export type Me = {
  /** Used only when I show myself to somebody. */
  readonly name: string | null;
  readonly photo: Photo | null;
  readonly phones: readonly MyPhone[];
  readonly nostr: { readonly npub: string; readonly via: NostrVia; readonly isReachable: boolean } | null;
};

/** `isMain`: the one that a reveal sends. `verified` turns false when a verification ran out. */
export type MyPhone = { readonly id: Id; readonly number: string; readonly verified: boolean; readonly isMain: boolean };

export const NOTICE_TYPES = ["requests", "messages", "offers", "friends"] as const;
export type NoticeType = (typeof NOTICE_TYPES)[number];

export type Notifications = {
  readonly access: Access;
  /** The main switch. Always false when the system says no. */
  readonly isOn: boolean;
  readonly types: Record<NoticeType, boolean>;
  /** iPhone: hours late while the app is closed. */
  readonly canBeLate: boolean;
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
  readonly licences: readonly { readonly name: string; readonly licence: string; readonly text: string }[];
};

export type AccountModel = {
  useMe(): Me;
  /** Empty removes it. */
  setName(name: string): Outcome<Reason<"too long">>;
  setPhoto(photo: PickedPhoto | null): Promise<Outcome<Reason<PhotoProblem>>>;
  setMainPhone(id: Id): void;
  removePhone(id: Id): void;

  /** True once the words were confirmed. */
  useBackedUp(): boolean;
  /** Ask only when they are shown. Do not keep them. */
  readPhrase(): Promise<Outcome<Reason<"unreadable">, readonly string[]>>;
  /** Three positions from 1 to 12, in the order to ask for them. */
  pickWordsToCheck(): readonly number[];
  checkWords(
    words: readonly { readonly position: number; readonly word: string }[],
  ): Promise<Outcome<{ readonly reason: "no match"; readonly positions: readonly number[] }>>;

  useNotifications(): Notifications;
  /** Turning on asks the system when it was never asked. */
  setNotifications(on: boolean): Promise<Outcome<Reason<"denied">>>;
  setNoticeType(type: NoticeType, on: boolean): void;

  usePreferences(): Preferences;
  setPreferences(changes: Partial<Preferences>): void;

  useAbout(): About;
  /** Text without personal data, ready to share. */
  exportDiagnostics(): Promise<Outcome<Reason<"failed">, string>>;
  /**
   * Ends the offers, leaves the clubs and removes everything here. `offers not ended`: no server took the last message.
   * Ask, then call it with `anyway`, and the offers stay visible until they expire, at most 14 days.
   */
  deleteAccount(options?: { readonly anyway: boolean }): Promise<Outcome<Reason<"offers not ended">>>;
};
