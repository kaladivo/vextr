import { effect, signal, untracked } from "@preact/signals-core";
import { DAY, unixNow, type ChatMessage, type Hex, type OwnOffer } from "@vextr/core";
import type { Notifications, NoticeType, Preferences } from "@/model/account";
import type { Access, ChatNotice, Notice, NoticeText } from "@/model/app";
import type { FriendQuestion } from "@/model/people";
import type { Device } from "./device/device";
import { preferencesOf } from "./settings";
import { view } from "./reactive";
import type { State } from "./state";

/** Older messages that this device reads for the first time, such as after a restore, are no news. */
const NEWS_FOR = 7 * DAY;

const DEFAULTS: Pick<Notifications, "isOn" | "types"> = { isOn: false, types: { friends: true, requests: true, messages: true, trades: true, reveals: true, offers: true, ending: true } };

/** What arrives in a chat. */
const IN_CHATS: readonly NoticeType[] = ["requests", "messages", "trades", "reveals"];

const NOTICE_OF: Partial<Record<ChatMessage["type"], { readonly notice: ChatNotice; readonly type: NoticeType }>> = {
  request: { notice: "request", type: "requests" },
  accept: { notice: "message", type: "messages" },
  text: { notice: "message", type: "messages" },
  file: { notice: "message", type: "messages" },
  trade: { notice: "trade", type: "trades" },
  "trade-ok": { notice: "agreed", type: "trades" },
  "reveal-ask": { notice: "reveal", type: "reveals" },
  "reveal-ok": { notice: "revealed", type: "reveals" },
};

/** Notifications of the system. They show only while nobody looks at the app. */
export function createNotices({ settings, tables }: State, device: Device) {
  const access = signal<Access>("not asked");
  const opened = signal<Notice | null>(null);
  const arrived = signal<readonly { readonly chatId: string; readonly message: ChatMessage }[]>([]);
  const describe = signal<((notice: Notice, language: Preferences["language"]) => NoticeText) | null>(null);

  function chosen(): Pick<Notifications, "isOn" | "types"> {
    const { isOn, types } = settings.local.get("notifications") ?? DEFAULTS;
    // Trades and reveals had no switches of their own at first.
    const { messages = true } = types;
    return { isOn, types: { ...DEFAULTS.types, trades: messages, reveals: messages, ...types } };
  }
  const isWanted = (type: NoticeType) => chosen().isOn && chosen().types[type] && access.value === "allowed";
  const textOf = (notice: Notice) =>
    describe.value?.(notice, preferencesOf(settings.shared.get("preferences"), device.linkLanguage).language) ?? null;

  function show(id: string, type: NoticeType, notice: Notice) {
    const text = !device.isActive() && untracked(() => isWanted(type) && textOf(notice));
    if (text) device.notifications.show(id, text, notice);
  }

  function announce(chatId: string, message: ChatMessage) {
    const known = NOTICE_OF[message.type];
    const isBlocked = untracked(() => tables.chat.get(chatId)?.blocked);
    if (known && !isBlocked && message.at > unixNow() - NEWS_FOR) show(chatId, known.type, { type: known.notice, chatId });
  }

  /** A day before offers of mine end. The phone shows it by itself, so it also works when nothing wakes the app. */
  function endingOf(mine: Iterable<OwnOffer>) {
    const tomorrow = unixNow() + DAY;
    const ends = [...mine].flatMap(({ offer }) => (offer.status === "active" && offer.expiresAt > tomorrow ? [offer.expiresAt] : []));
    const first = Math.min(...ends);
    const notice: Notice = { type: "ending", count: ends.filter((end) => end < first + DAY).length };
    const text = ends.length > 0 && isWanted("ending") && textOf(notice);
    return text ? { text, notice, at: first - DAY } : null;
  }
  const readAccess = async () => {
    access.value = await device.notifications.access();
  };
  device.notifications.onOpened((notice) => {
    opened.value = notice;
  });

  return {
    access,
    opened,
    chosen,
    textOf,
    /** Whether the system allows it is asked only after the start, so it does not count here. */
    wantsChats: () => chosen().isOn && IN_CHATS.some((type) => chosen().types[type]),
    readAccess,
    setText(next: NonNullable<typeof describe.value>) {
      describe.value = next;
    },
    async setOn(isOn: boolean): Promise<boolean> {
      if (isOn && access.peek() !== "allowed") access.value = await device.notifications.ask();
      const isAllowed = access.peek() === "allowed";
      settings.local.set("notifications", { ...chosen(), isOn: isOn && isAllowed });
      return !isOn || isAllowed;
    },
    setType: (type: NoticeType, isOn: boolean) =>
      settings.local.set("notifications", { ...chosen(), types: { ...chosen().types, [type]: isOn } }),
    onMessage(chatId: string, message: ChatMessage) {
      arrived.value = [...arrived.peek(), { chatId, message }];
    },
    /** Heard from for the first time. */
    onFriend() {
      show("friends", "friends", { type: "new friend" });
    },
    /** Another device of mine may have blocked or hidden what arrives, so nothing is shown before `isUpToDate`. */
    start(
      isUpToDate: () => boolean,
      newOffers: { readonly value: number },
      questions: { readonly value: readonly FriendQuestion[] },
      mine: { readonly value: ReadonlyMap<Hex, OwnOffer> },
    ) {
      const ending = view(() => endingOf(mine.value.values()));
      const stopEnding = effect(() => {
        if (access.value !== "not asked") device.notifications.plan("ending", ending.value);
      });
      const stopMessages = effect(() => {
        if (!isUpToDate() || arrived.value.length === 0) return;
        for (const { chatId, message } of arrived.value) announce(chatId, message);
        arrived.value = [];
      });
      let lastCount = 0;
      const stopOffers = effect(() => {
        if (!isUpToDate()) return;
        const count = newOffers.value;
        if (count > lastCount) show("offers", "offers", { type: "offers", count });
        lastCount = count;
      });
      const stopQuestions = effect(() => {
        for (const question of questions.value) {
          if (question.type === "new key") show(question.id, "friends", { type: "friend check", name: question.friend.name });
        }
      });
      return () => {
        stopEnding();
        stopMessages();
        stopOffers();
        stopQuestions();
      };
    },
  };
}
export type Notices = ReturnType<typeof createNotices>;
