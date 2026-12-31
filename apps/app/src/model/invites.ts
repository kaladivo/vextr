import type { Outcome, Reason } from "./outcome";
import type { Id, NamedPerson, Seconds } from "./shared";

/** My link for one friend, also as a QR code. It works once, for a day. */
export type MyCode =
  /** The friend sees a nickname, so ask for it first. */
  | { readonly state: "needs name" }
  | {
      readonly state: "ready" | "expired";
      readonly name: string;
      readonly link: string;
      readonly expiresAt: Seconds;
    }
  | { readonly state: "used"; readonly name: string; readonly friend: NamedPerson };

/** `appLink` opens the app on a phone that has it, because `link` opens the browser. */
type Link = { readonly link: string; readonly appLink: string };

/** What a scanned code, a pasted text or an opened link means. Nothing is added before the user agrees. */
export type Invite =
  | (Link & {
      readonly type: "friend";
      /** The nickname they chose. */
      readonly name: string;
      /** Set when they are in my list already. */
      readonly friend: NamedPerson | null;
      readonly problem: "expired" | "own code" | "blocked" | null;
    })
  | (Link & {
      readonly type: "club";
      /** Comes from the link, so anyone could have written it. */
      readonly name: string;
      readonly circle: Id;
      /** New hosts this device will connect to after joining. They come from the link, too. */
      readonly relays: readonly string[];
      readonly problem: "already in" | null;
    })
  | { readonly type: "unknown" };

export type InvitesModel = {
  /** A new code is made when the old one is used up and a screen shows it. */
  useMyCode(): MyCode;
  setMyName(name: string): void;
  newCode(): void;
  /** One more link, for a message. The code on the screen stays. Null without a name. */
  newLink(): string | null;
  /** The text can be a whole message with a link in it. */
  read(text: string): Invite;
  /**
   * `nickname` is mine for them, `myName` is sent to them. They stay `isWaiting` until their app answers. Somebody in my
   * list already keeps the names and gets one more hello with this link, which repairs a friendship that waits.
   */
  addFriend(
    link: string,
    names: { readonly nickname: string; readonly myName: string },
  ): Promise<Outcome<Reason<"unknown" | "expired" | "own code" | "blocked" | "no name">, NamedPerson>>;
};
