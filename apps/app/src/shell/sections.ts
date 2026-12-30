import { usePathname } from "expo-router";
import type { ListName } from "@/ui/theme";

/** The lists that stand next to a detail on a wide screen. */
export type Section = ListName;

const sections: Readonly<Record<string, Section>> = {
  market: "market",
  filters: "market",
  crowd: "market",
  "hidden-circles": "market",
  invite: "market",
  offer: "market",
  "my-offers": "my-offers",
  "my-offer": "my-offers",
  chats: "chats",
  chat: "chats",
  people: "people",
  friends: "people",
  friend: "people",
  connecting: "people",
  blocked: "people",
  "reset-circle": "people",
  club: "people",
  account: "account",
};

const lists = new Set(["/market", "/my-offers", "/chats", "/people", "/account"]);
/** Dialogs that stand over a list when there is no room for two panes. */
const overLists = /^\/(filters$|account\/preference\/)/;

/** Which list belongs to the open page. Null in the steps of a flow, which have the whole width. */
export const useSection = () => {
  const [, first = ""] = usePathname().split("/");
  return sections[first] ?? null;
};

/** Where the user is, for the frame. */
export const usePlace = () => {
  const pathname = usePathname();
  const isList = lists.has(pathname);
  return {
    pathname,
    section: useSection(),
    isList,
    /** Alone in the window, the list shows for these. */
    showsList: isList || overLists.test(pathname),
    isTab: isList && pathname !== "/account",
    isFlow: pathname.startsWith("/bring"),
    isNewOffer: pathname === "/new-offer",
  };
};
