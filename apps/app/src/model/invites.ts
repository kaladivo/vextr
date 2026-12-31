import type { Outcome, Reason } from "./outcome";
import type { Id, NamedPerson, Seconds } from "./shared";

/** My QR code for one friend. It works once. */
export type MyCode =
  /** The friend sees a nickname, so ask for it first. */
  | { readonly state: "needs name" }
  | {
      readonly state: "ready" | "expired";
      readonly name: string;
      /** Content of the QR code. */
      readonly qr: string;
      /** The same as a web link, for sharing. It also expires. */
      readonly link: string;
      readonly expiresAt: Seconds;
    }
  | { readonly state: "used"; readonly name: string; readonly friend: NamedPerson };

/** What a scanned code, a pasted text or an opened link means. Nothing is added before the user agrees. */
export type Invite =
  | {
      readonly type: "friend";
      readonly link: string;
      /** The nickname they chose. */
      readonly name: string;
      readonly problem: "expired" | "own code" | "already friends" | "blocked" | null;
    }
  | {
      readonly type: "club";
      readonly link: string;
      /** Comes from the link, so anyone could have written it. */
      readonly name: string;
      readonly circle: Id;
      /** Hosts this device will connect to after joining. They come from the link, too. */
      readonly relays: readonly string[];
      readonly problem: "already in" | null;
    }
  | { readonly type: "unknown" };

export type InvitesModel = {
  /** A new code is made when the old one is used up and a screen shows it. */
  useMyCode(): MyCode;
  setMyName(name: string): void;
  newCode(): void;
  read(text: string): Invite;
  /** `nickname` is mine for them, `myName` is sent to them. */
  addFriend(
    link: string,
    names: { readonly nickname: string; readonly myName: string },
  ): Promise<Outcome<Reason<"unknown" | "expired" | "own code" | "already friends" | "blocked" | "no name">, NamedPerson>>;
  /** Where to get the app. Carries no invitation, because codes last only 15 minutes. */
  readonly appLink: string;
};
