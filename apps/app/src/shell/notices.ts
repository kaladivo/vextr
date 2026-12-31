import { type Href, useRouter } from "expo-router";
import { useEffect } from "react";
import { i18nFor } from "@/i18n";
import { model, type Notice, type NoticeText, type Preferences, useOpenedNotice, useSession } from "@/model";
import { removeSheets } from "@/ui/sheet";

const describe = (notice: Notice, language: Preferences["language"]): NoticeText => {
  const { t } = i18nFor(language);
  const text = (name: "newRequest" | "newMessage" | "tradeUpdate" | "tradeAgreed" | "reveal" | "revealed"): NoticeText => ({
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
    case "agreed":
      return text("tradeAgreed");
    case "reveal":
    case "revealed":
      return text(notice.type);
    case "offers":
      return {
        title: t("account.notifications.push.newOffersTitle"),
        body: t("account.notifications.push.newOffersBody", { count: notice.count }),
      };
    case "ending":
      return {
        title: t("account.notifications.push.endingTitle", { count: notice.count }),
        body: t("account.notifications.push.endingBody", { count: notice.count }),
      };
    case "new friend":
      return {
        title: t("account.notifications.push.newFriendTitle"),
        body: t("account.notifications.push.newFriendBody"),
      };
    case "friend check":
      return {
        title: t("account.notifications.push.friendChangeTitle"),
        body: t("account.notifications.push.friendChangeBody", { name: notice.name }),
      };
    case "something new":
      return { title: t("account.notifications.push.somethingNew"), body: "" };
  }
};

/** Outside of components, because the system also wakes the app to write a notification without showing it. */
model.app.setNoticeText(describe);

const pageOf = (notice: Notice): Href => {
  switch (notice.type) {
    case "offers":
      return "/market";
    case "ending":
      return "/my-offers";
    case "new friend":
    case "friend check":
      return "/people";
    case "something new":
      return "/chats";
    default:
      return { pathname: "/chat/[id]", params: { id: notice.chatId } };
  }
};

/** A tap on a notification opens its page. */
export const useNotices = () => {
  const router = useRouter();
  const opened = useOpenedNotice();
  const isReady = useSession().state === "ready";

  useEffect(() => {
    if (!opened || !isReady) return;
    model.app.forgetOpenedNotice();
    removeSheets();
    router.navigate(pageOf(opened));
  }, [isReady, opened, router]);
};
