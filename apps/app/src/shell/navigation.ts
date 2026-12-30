import { type Href, useGlobalSearchParams, usePathname, useRootNavigationState, useRouter } from "expo-router";
import { Platform } from "react-native";
import { useRoom } from "@/ui/theme";

/** Goes back, or to `fallback` when the page was opened by a link. */
export const useGoBack = (fallback: Href) => {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace(fallback));
};

/** The same for a page that stands next to its list on a wide screen, where it needs no arrow: undefined then. */
export const useDetailBack = (list: Href) => {
  const router = useRouter();
  const goBack = useGoBack(list);
  const { isWide } = useRoom();
  const stack = useRootNavigationState().routes[0]?.state;
  // A pasted address has the market below it, and a chat has to go back to the chats.
  const isOverTabs = stack?.routes[(stack.index ?? 0) - 1]?.name === "(tabs)";
  if (isWide) return undefined;
  return Platform.OS === "web" && isOverTabs ? () => router.dismissTo(list) : goBack;
};

type Detail = "offer" | "my-offer" | "chat" | "friend" | "club";

/** For the rows of a list: the id that is open next to it on a wide screen, and how to open another one. */
export const useDetail = (detail: Detail) => {
  const router = useRouter();
  const pathname = usePathname();
  const { id } = useGlobalSearchParams<{ id?: string }>();
  const { isWide } = useRoom();
  const isOpen = isWide && pathname.startsWith(`/${detail}/`);
  return {
    openId: isOpen ? (id ?? null) : null,
    /** For the `href` of a row, so that it opens in a new tab as well. */
    hrefOf: (rowId: string) => `/${detail}/${encodeURIComponent(rowId)}`,
    open: (nextId: string) => {
      const href = { pathname: `/${detail}/[id]`, params: { id: nextId } } as const;
      // Next to the list one page takes the place of the other, or Back would walk through all of them.
      if (isOpen) router.replace(href);
      else router.push(href);
    },
  };
};
