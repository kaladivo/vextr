import { type Href, useRouter } from "expo-router";
import { useEffect } from "react";
import { type I18n, i18nFor, useI18n } from "@/i18n";
import { model, type Notice, type NoticeText, useOpenedNotice } from "@/model";
import { removeSheets } from "@/ui/sheet";

const describe =
  ({ t }: I18n) =>
  (notice: Notice): NoticeText => {
    const text = (name: "newRequest" | "newMessage" | "tradeUpdate" | "reveal"): NoticeText => ({
      title: t(`account.notifications.push.${name}Title`),
      body: t(`account.notifications.push.${name}Body`),
    });
    switch (notice.type) {
      case "request":
        return text("newRequest");
      case "message":
        return text("newMessage");
      case "trade":
        return text("tradeUpdate");
      case "reveal":
        return text("reveal");
      case "offers":
        return {
          title: t("account.notifications.push.newOffersTitle"),
          body: t("account.notifications.push.newOffersBody", { count: notice.count }),
        };
      case "friend check":
        return {
          title: t("account.notifications.push.friendChangeTitle"),
          body: t("account.notifications.push.friendChangeBody", { name: notice.name }),
        };
    }
  };

/** Outside of components, because the system also wakes the app to write a notification without showing it. */
model.app.setNoticeText(describe(i18nFor("system")));

const pageOf = (notice: Notice): Href => {
  switch (notice.type) {
    case "offers":
      return "/market";
    case "friend check":
      return "/people";
    default:
      return { pathname: "/chat/[id]", params: { id: notice.chatId } };
  }
};

/** Notifications speak the language of the app, and a tap on one opens its page. */
export const useNotices = () => {
  const i18n = useI18n();
  const router = useRouter();
  const opened = useOpenedNotice();

  useEffect(() => model.app.setNoticeText(describe(i18n)), [i18n]);

  useEffect(() => {
    if (!opened) return;
    model.app.forgetOpenedNotice();
    removeSheets();
    router.navigate(pageOf(opened));
  }, [opened, router]);
};
