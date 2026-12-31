import { effect, signal } from "@preact/signals-core";
import { DAY, unixNow, type ChatMessage } from "@vextr/core";
import type { Notifications, NoticeType, Preferences } from "@/model/account";
import type { Access, Notice, NoticeText } from "@/model/app";
import type { FriendQuestion } from "@/model/people";
import type { Device } from "./device/device";
import { preferencesOf } from "./settings";
import type { State } from "./state";

const DEFAULTS: Pick<Notifications, "isOn" | "types"> = { isOn: false, types: { requests: true, messages: true, offers: true, friends: true } };

const NOTICE_OF: Partial<Record<ChatMessage["type"], { readonly notice: "request" | "message" | "trade" | "reveal"; readonly type: NoticeType }>> = {
  request: { notice: "request", type: "requests" },
  accept: { notice: "message", type: "messages" },
  text: { notice: "message", type: "messages" },
  file: { notice: "message", type: "messages" },
  trade: { notice: "trade", type: "messages" },
  "trade-ok": { notice: "trade", type: "messages" },
  "reveal-ask": { notice: "reveal", type: "messages" },
  "reveal-ok": { notice: "reveal", type: "messages" },
};

/** Notifications of the system. They show only while nobody looks at the app. */
export function createNotices({ settings }: State, device: Device) {
  const access = signal<Access>("not asked");
  const opened = signal<Notice | null>(null);
  let describe: ((notice: Notice, language: Preferences["language"]) => NoticeText) | null = null;
  const chosen = () => settings.local.get("notifications") ?? DEFAULTS;

  function show(id: string, type: NoticeType, notice: Notice) {
    const { isOn, types } = chosen();
    if (!isOn || !types[type] || access.peek() !== "allowed" || device.isActive() || !describe) return;
    const { language } = preferencesOf(settings.shared.get("preferences"), device.linkLanguage);
    device.notifications.show(id, describe(notice, language), notice);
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
    readAccess,
    setText(next: typeof describe) {
      describe = next;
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
      const known = NOTICE_OF[message.type];
      // An old message that this device reads for the first time is no news.
      if (known && message.at > unixNow() - DAY) show(chatId, known.type, { type: known.notice, chatId });
    },
    /** Watches what is not a message. */
    start(newOffers: { readonly value: number }, questions: { readonly value: readonly FriendQuestion[] }) {
      const stopOffers = effect(() => {
        if (newOffers.value > 0) show("offers", "offers", { type: "offers", count: newOffers.value });
      });
      const stopQuestions = effect(() => {
        for (const question of questions.value) {
          if (question.type === "new key") show(question.id, "friends", { type: "friend check", name: question.friend.name });
        }
      });
      return () => {
        stopOffers();
        stopQuestions();
      };
    },
  };
}
export type Notices = ReturnType<typeof createNotices>;
