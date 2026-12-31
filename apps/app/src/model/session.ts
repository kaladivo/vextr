import type { Outcome, Reason } from "./outcome";

export type Session =
  /** The storage is still opening. */
  | { readonly state: "opening" }
  /** No account on this device: Welcome. */
  | { readonly state: "none" }
  | { readonly state: "restoring"; readonly step: RestoreStep }
  /** An account that has not agreed to the rules yet, or only to older ones. Nothing else opens before `agreeToRules`. */
  | { readonly state: "rules" }
  | { readonly state: "ready" };

/** Raise it when the rules change, and everybody is asked again. */
export const RULES = 1;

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

/**
 * `unreachable`: no sync server answered, so nothing happened. `nothing found`: they know no account with this key.
 * `incomplete`: some servers did not answer, and another try may reach them.
 */
export type EraseProblem = "invalid" | "unreachable" | "nothing found" | "incomplete";

export type SessionModel = {
  useSession(): Session;
  /** Makes an account without asking for anything. */
  lookAround(): void;
  agreeToRules(): void;
  /** Accepts any spacing and letter case. */
  restore(recoveryKey: string): Promise<Outcome<Reason<"invalid">>>;
  keepWaiting(): void;
  startFresh(): void;
  finishRestore(): void;
  /** Back to Welcome. */
  cancelRestore(): void;
  /** Deletes the account of this key. Another account on this device stays as it is. */
  erase(recoveryKey: string): Promise<Outcome<Reason<EraseProblem>>>;
};
