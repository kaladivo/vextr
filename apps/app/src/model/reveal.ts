import type { Outcome, Reason } from "./outcome";
import type { Id, Photo } from "./shared";
import type { RevealField } from "@vextr/core";

export type { RevealField } from "@vextr/core";
export const REVEAL_FIELDS: readonly RevealField[] = ["name", "photo", "phone", "npub"];

/** Name and photo are always chosen by the person. `verified` needs a valid proof. Null: not shown to me. */
export type RevealedPerson = {
  readonly name: string | null;
  readonly photo: Photo | null;
  readonly phone: { readonly number: string; readonly verified: boolean } | null;
  readonly npub: { readonly npub: string; readonly verified: boolean } | null;
};

export type RevealQuestion =
  | { readonly state: "none" }
  | { readonly state: "you asked"; readonly fields: readonly RevealField[] }
  | { readonly state: "they asked"; readonly id: Id; readonly fields: readonly RevealField[] }
  | { readonly state: "they declined" }
  /** I sent these. Theirs have not arrived and may never come. */
  | { readonly state: "waiting for theirs"; readonly fields: readonly RevealField[] };

/** People can ask again later for more fields, so an open question and known details can come together. */
export type Reveal = {
  readonly question: RevealQuestion;
  /** What they have from me. */
  readonly sent: readonly RevealField[];
  readonly theirs: RevealedPerson | null;
  /** `needs phone or npub`: a name and a photo are not enough to find each other. A QR code works. */
  readonly friendship: "not yet" | "needs phone or npub" | "possible" | "friends";
};

export type AnswerProblem =
  /** They took the question back or asked something else in the meantime. */
  | "question changed"
  /** One of the fields is empty in my account. */
  | "not set"
  /** The signer app holds the npub and has to confirm it. */
  | "signer refused"
  | "signer unreachable";

/** Exactly what would be sent. Null: set it in Account first. */
export type MyDetails = {
  readonly name: string | null;
  readonly photo: Photo | null;
  readonly phone: string | null;
  readonly npub: string | null;
};

export type RevealModel = {
  useMyDetails(): MyDetails;
  /** They see which fields, not the values. */
  ask(chatId: Id, fields: readonly RevealField[]): Outcome<Reason<"nothing chosen" | "not set">>;
  /** Sends everything they asked for. */
  accept(chatId: Id, questionId: Id): Promise<Outcome<Reason<AnswerProblem>>>;
  /** Says no to their question and asks with other fields. They have to answer again. */
  askInstead(
    chatId: Id,
    questionId: Id,
    fields: readonly RevealField[],
  ): Outcome<Reason<"nothing chosen" | "not set" | "question changed">>;
  decline(chatId: Id, questionId: Id): void;
  addAsFriend(chatId: Id, name: string): Outcome<Reason<"needs phone or npub" | "already friends" | "blocked">, Id>;
};
