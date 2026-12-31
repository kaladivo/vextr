import type { Country } from "@vextr/phone-numbers";
import type { Outcome, Reason } from "./outcome";
import type { Id, NamedPerson, Seconds } from "./shared";

export type { Country };
export type Countries = {
  /** Of my confirmed number, or else of this device. */
  readonly own: Country;
  readonly all: readonly { readonly id: Country; readonly callingCode: string }[];
  /** Of a number with a calling code, also while it is typed. */
  readonly of: (typed: string) => Country | null;
};

export type SendProblem =
  /** The verifier or its SMS provider does not take it. */
  | "invalid number"
  | "country not supported"
  | "sms unavailable"
  /** The verifier sent all its messages for today. */
  | "daily limit"
  /** This number or this connection asked too often. See `sendAgainAt`. */
  | "too many requests"
  /** Somebody, maybe not me, asked too often for codes for this number. See `sendAgainAt`. */
  | "too many codes"
  /** The clock of this device is wrong. */
  | "wrong clock"
  | "offline"
  /** The verifier gave an answer that cannot be right. */
  | "failed";

/** After `too many tries` and `expired` only a new code helps. */
export type CodeProblem = SendProblem | "wrong code" | "too many tries" | "expired";

export type Verification =
  | {
      readonly step: "number";
      readonly sending: boolean;
      readonly problem: SendProblem | null;
      readonly sendAgainAt: Seconds | null;
    }
  | {
      readonly step: "code";
      /** As people write it. */
      readonly number: string;
      readonly checking: boolean;
      readonly sending: boolean;
      readonly problem: CodeProblem | null;
      readonly sendAgainAt: Seconds;
    }
  | { readonly step: "verified"; readonly number: string };

export type ContactRow = NamedPerson & {
  /** Null only for a friend in `useReview`. */
  readonly number: string | null;
  readonly leftOut: boolean;
  /** Only `useReview` says it. Friends who are not chosen there are removed. */
  readonly isFriend?: boolean;
};

export type Contacts =
  /** Explain first, then `readContacts` shows the question of the system. */
  | { readonly state: "not asked" }
  | { readonly state: "loading" }
  | { readonly state: "denied" }
  /** Web: `importContacts` or `typeContacts`. */
  | { readonly state: "no address book" }
  /** Nobody has a number that can be used. Short codes and toll-free numbers do not count. */
  | { readonly state: "none found" }
  | {
      readonly state: "ready";
      /** The system shows only some contacts to the app. `chooseContacts` changes that. */
      readonly limited: boolean;
      /** Left out people first, then by name. Only those that match the search. */
      readonly rows: readonly ContactRow[];
      /** Counts everyone. */
      readonly selected: number;
    };

export type LookupServer = { readonly name: string; readonly answers: boolean };

/** Goes on in the background, whatever screen is open. */
export type Lookup =
  | { readonly state: "none" }
  | {
      /** `waiting`: a server does not answer. All of them have to, so there is no half result. */
      readonly state: "running" | "waiting";
      readonly done: number;
      readonly total: number;
      /** The directories and the verifier. */
      readonly servers: readonly LookupServer[];
    }
  /** What was checked stays. The rest goes on by itself. */
  | {
      readonly state: "limit reached";
      readonly done: number;
      readonly total: number;
      /** False when too many new people came today, which has nothing to do with me. */
      readonly isMine: boolean;
      readonly moreAt: Seconds | null;
    }
  /** The servers no longer accept the verification of my number. */
  | { readonly state: "verify again" }
  | {
      readonly state: "finished";
      /** They become friends once they have my number, too. */
      readonly onVextr: readonly NamedPerson[];
      /** Saved numbers that now connect me to others, also those of people on Vextr. */
      readonly connecting: number;
    };

export type PhoneModel = {
  useVerification(): Verification;
  /** Null while they load. */
  useCountries(): Countries | null;
  /** `country` is for a number without a calling code. The value is the number to confirm and to pass to `sendCode`. */
  checkNumber(country: Country | null, typed: string): Promise<Outcome<Reason<"invalid number" | "offline">, string>>;
  sendCode(number: string): void;
  sendCodeAgain(): void;
  confirmCode(code: string): void;
  /** Back to the first step, also to add another number. */
  changeNumber(): void;

  useContacts(search: string): Contacts;
  readContacts(): void;
  /** iPhone: the system list for limited access. */
  chooseContacts(): void;
  /** The text of a .vcf file. */
  importContacts(vcf: string): Promise<Outcome<Reason<"unreadable file" | "no numbers" | "offline">>>;
  /** One number per line, with an optional name after a comma. */
  typeContacts(lines: string): Promise<Outcome<{ readonly reason: "invalid numbers"; readonly numbers: readonly string[] } | Reason<"offline">>>;
  /** Remembered. Before the lookup it also keeps the number from being looked up. */
  leaveOut(contacts: readonly Id[], leftOut: boolean): void;
  /**
   * After an incomplete restore: the contacts and all friends, by name. Everybody is left out, because who was blocked is
   * not known any more.
   */
  useReview(search: string): Contacts;
  /** Leaves out everybody else. A friend who is left out is no friend any more. */
  finishReview(chosen: readonly Id[]): void;

  useLookup(): Lookup;
  startLookup(): void;
  retryLookup(): void;
};
