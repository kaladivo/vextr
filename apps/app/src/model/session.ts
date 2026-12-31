import type { Outcome, Reason } from "./outcome";

export type Session =
  /** The storage is still opening. Keep the splash screen. */
  | { readonly state: "opening" }
  /** No account on this device: Welcome. */
  | { readonly state: "none" }
  | { readonly state: "restoring"; readonly step: RestoreStep }
  | { readonly state: "ready" };

/** Nothing is sent to anyone during these steps. */
export type RestoreStep =
  | { readonly type: "searching" }
  /** The sync servers answered and have nothing: `keepWaiting` or `startFresh`. */
  | { readonly type: "nothing yet" }
  /** No sync server answered: `keepWaiting` tries again. */
  | { readonly type: "unreachable" }
  /** Leave it with `finishRestore`. */
  | { readonly type: "found"; readonly friends: number; readonly offers: number; readonly chats: number }
  /** After `startFresh`, because blocks and left out contacts are lost. Use the contact picker, then `finishReview` and `finishRestore`. */
  | { readonly type: "review contacts" };

export type PhraseFailure =
  | { readonly reason: "wrong count"; readonly count: number }
  /** The first word that is not in the list. */
  | { readonly reason: "unknown word"; readonly word: string }
  /** All words exist, but not together in this order. */
  | Reason<"wrong words">;

export type SessionModel = {
  useSession(): Session;
  /** Makes an account without asking for anything. */
  lookAround(): void;
  /** Accepts any spacing and letter case. */
  restore(phrase: string): Promise<Outcome<PhraseFailure>>;
  keepWaiting(): void;
  startFresh(): void;
  finishRestore(): void;
  /** Back to Welcome. */
  cancelRestore(): void;
};
