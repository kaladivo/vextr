import type { Preferences } from "./account";
import type { Id } from "./shared";

export type AppStatus = {
  /** True after five seconds without a connection. */
  readonly offline: boolean;
  /** Changes of mine that wait for a connection. */
  readonly queued: number;
  /** `temporary`: a private window that may lose everything. `full`: nothing new can be saved. */
  readonly storage: "fine" | "temporary" | "full";
  /** Others do not get what this device sends while its time is wrong. */
  readonly wrongClock: boolean;
  /** Set when no screen can work. Show it instead of all of them. */
  readonly blocked: Blocked | null;
};

export type Blocked =
  /** Web: Vextr is open in another tab. Solved by `takeOver`. */
  | "other tab"
  /** The data was written by a newer version of the app. */
  | "app too old"
  /** Solved by `restart`, if at all. */
  | "storage failed";

/** Unread messages, and questions about people. */
export type Badges = { readonly chats: number; readonly people: number };

export type Access = "not asked" | "allowed" | "denied";

/** What a system notification is about. It never names anyone but a friend. */
export type Notice =
  | { readonly type: ChatNotice; readonly chatId: Id }
  /** `ending`: so many offers of mine end within a day. */
  | { readonly type: "offers" | "ending"; readonly count: number }
  | { readonly type: "new friend" }
  | { readonly type: "friend check"; readonly name: string }
  /** From a browser that was woken without the app. */
  | { readonly type: "something new" };
export type ChatNotice = "request" | "message" | "trade" | "agreed" | "reveal" | "revealed";

export type NoticeText = { readonly title: string; readonly body: string };

export type AppModel = {
  useStatus(): AppStatus;
  /** Numbers on the tabs. */
  useBadges(): Badges;
  retryConnection(): void;
  takeOver(): void;
  restart(): void;
  /** Waits until everything I changed is on the disk. A browser may close the page right after. False when the disk is full. */
  saved(): Promise<boolean>;

  /** For scanning QR codes. */
  useCamera(): Access;
  askForCamera(): Promise<void>;
  openSystemSettings(): void;

  /** Call it once while the app loads, outside of components, because notifications are also written in the background. */
  setNoticeText(describe: (notice: Notice, language: Preferences["language"]) => NoticeText): void;
  /** The notification that opened the app. Navigate, then call `forgetOpenedNotice`. */
  useOpenedNotice(): Notice | null;
  forgetOpenedNotice(): void;
};
