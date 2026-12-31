import type { Outcome, Reason } from "./outcome";
import type { Id, NamedPerson } from "./shared";

export type NostrVia = "signer" | "extension" | "key";

export type NostrProblem =
  | "invalid key"
  | "invalid link"
  /** The person or the signer said no. */
  | "refused"
  | "no answer"
  | "unreachable"
  /** The signer lacks something Vextr needs. */
  | "unsupported"
  | "directory unavailable"
  | "too many requests"
  | "wrong clock"
  | "offline";

export type NostrLogin =
  | {
      readonly state: "signed out";
      /** `not here` on phones: do not show it at all. */
      readonly extension: "ready" | "missing" | "not here";
      readonly problem: NostrProblem | null;
    }
  /** `link` opens a signer app and is also the content of the QR code. Null when there is nothing to open. */
  | {
      readonly state: "waiting";
      readonly via: NostrVia;
      readonly link: string | null;
      /** Where the signer wants a yes. A browser may have kept it from opening by itself. */
      readonly page: string | null;
    }
  | { readonly state: "signed in"; readonly via: NostrVia; readonly npub: string };

export type Follow = NamedPerson & {
  readonly npub: string;
  readonly chosen: boolean;
  /** Before, and also when they are not a friend yet. */
  readonly isAdded: boolean;
  readonly isFriend: boolean;
};

/** The people I follow or have in a list. */
export type Follows =
  | { readonly state: "loading" }
  | { readonly state: "failed"; readonly reason: "offline" | "no answer" }
  | { readonly state: "none" }
  /** `rows` match the search, `chosen` counts everyone. */
  | { readonly state: "ready"; readonly rows: readonly Follow[]; readonly chosen: number };

/** The people in them are among the follows as soon as my signer has opened them. */
export type PrivateLists = {
  /** `opening` can wait for a yes in the signer. */
  readonly access:
    | "opening"
    | "open"
    | "not opened"
    /** I connected nostr on another device, and this one has nothing to open them with. */
    | "elsewhere";
  /** What the relays of Linky have. `found` also when `access` is `not opened`. */
  readonly linky: "not asked" | "searching" | "found" | "nothing found" | "no answer";
};

export type NostrModel = {
  useLogin(): NostrLogin;
  /** Makes the link for a signer app and waits. */
  startSigner(): void;
  /** A `bunker://` link that the signer app shows. */
  connectSignerLink(link: string): void;
  startExtension(): void;
  /** An nsec. */
  signInWithKey(key: string): void;
  cancelLogin(): void;
  signOut(): void;

  useFollows(search: string): Follows;
  usePrivateLists(): PrivateLists;
  retryFollows(): void;
  /** Asks the signer again after `not opened`. */
  openPrivateLists(): void;
  /** Tells the relays of Linky my npub. They also carry my offers and see the same internet address, so say that before. */
  findLinkyContacts(): void;
  choose(follows: readonly Id[], chosen: boolean): void;
  /** Says how many of them are on Vextr. They become friends once they pick me, too. */
  addChosen(): Promise<
    Outcome<Reason<"nobody chosen" | "offline" | "directory unavailable" | "limit reached">, { readonly onVextr: number; readonly others: number }>
  >;
};
