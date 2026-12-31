import { type Href, useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { useI18n } from "@/i18n";
import { useBadges, useMarket, useSession } from "@/model";
import { AccountScreen } from "@/screens/start-people/account/AccountScreen";
import { ChatsScreen } from "@/screens/chats/ChatsScreen";
import { MarketScreen } from "@/screens/market/MarketScreen";
import { MyOffersScreen } from "@/screens/offers/MyOffersScreen";
import { PeopleScreen } from "@/screens/start-people/people/PeopleScreen";
import { DesktopFrame, Rail, type Shown } from "@/ui/DesktopFrame";
import { type Destination, TabBar } from "@/ui/TabBar";
import { useFrame, useRoom } from "@/ui/theme";
import { useKeyboard } from "./keyboard";
import { useListsInShell } from "./ListRoute";
import { MyPicture } from "./MyPicture";
import { type Section, usePlace } from "./sections";
import { Shortcuts } from "./Shortcuts";
import { SkipLink } from "./SkipLink";
import { usePageTitle } from "./usePageStyle";

const screens: Readonly<Record<Section, ReactNode>> = {
  market: <MarketScreen />,
  "my-offers": <MyOffersScreen />,
  chats: <ChatsScreen />,
  people: <PeopleScreen />,
  account: <AccountScreen />,
};

/** The three places of the app, for the tab bar and for the rail. */
export const usePlaces = (section: Section | null, go: (href: Href) => void): readonly Destination[] => {
  const { t } = useI18n();
  const badges = useBadges();
  const spoken = (label: string, badge: "chats.unreadA11y" | "people.questionsA11y", count: number) =>
    count > 0 ? `${label}, ${t(badge, { count })}` : label;
  return [
    {
      icon: "market",
      label: t("nav.market"),
      spokenLabel: t("nav.a11y.marketTab"),
      chosen: section === "market" || section === "my-offers",
      href: "/market",
      onPress: () => go("/market"),
    },
    {
      icon: "chats",
      label: t("nav.chats"),
      spokenLabel: spoken(t("nav.a11y.chatsTab"), "chats.unreadA11y", badges.chats),
      chosen: section === "chats",
      badge: badges.chats,
      href: "/chats",
      onPress: () => go("/chats"),
    },
    {
      icon: "people",
      label: t("nav.people"),
      spokenLabel: spoken(t("nav.a11y.peopleTab"), "people.questionsA11y", badges.people),
      chosen: section === "people",
      badge: badges.people,
      href: "/people",
      onPress: () => go("/people"),
    },
  ];
};

/** Every list that was open once, so that it is where it was when it comes back. */
const useOpenedLists = (open: Section | null) => {
  const [opened, setOpened] = useState<readonly Section[]>([]);
  if (open === null || opened.includes(open)) return opened;
  setOpened([...opened, open]);
  return [...opened, open];
};

/** The steps of a flow stand over the list they were opened from. */
const useSectionBelow = (section: Section | null) => {
  const [below, setBelow] = useState<Section>("people");
  if (section !== null && section !== below) setBelow(section);
  return section ?? below;
};

/** What is open is not in it, because the browser keeps titles in its history. */
const useTitle = (hasAccount: boolean) => {
  const { t } = useI18n();
  const { section, pathname, isFlow, isNewOffer } = usePlace();
  const { chats } = useBadges();
  const names = {
    market: t("nav.market"),
    "my-offers": t("market.segments.myOffers"),
    chats: chats > 0 ? `${t("nav.chats")} (${chats})` : t("nav.chats"),
    people: t("nav.people"),
    account: t("nav.account"),
  };
  const flow = t(pathname === "/bring/qr" ? "bringPeople.qr.title" : "bringPeople.choose.title");
  const name = isNewOffer ? t("market.newOffer") : isFlow ? flow : section && names[section];
  return hasAccount && name ? `${name} - Vextr` : "Vextr";
};

/**
 * Around the navigator. The address decides what is open, and the width only how much of it fits, so every address works
 * at every width. Without an account the pages have the whole window.
 */
export function Shell({ children }: { readonly children: ReactNode }) {
  const { t } = useI18n();
  const router = useRouter();
  const { isWide, hasRail } = useRoom();
  const { rail } = useFrame();
  const isInShell = useListsInShell();
  const hasAccount = useSession().state === "ready";
  const { section, isList, isTab, isFlow, isNewOffer, showsList } = usePlace();
  const hasNobody = useMarket().empty === "no people";
  const below = useSectionBelow(section);
  const places = usePlaces(isFlow ? below : section, (href) => router.navigate(href));
  const openNewOffer = () => router.navigate("/new-offer");
  usePageTitle(useTitle(hasAccount));
  const focusContent = useKeyboard({ hasAccount, openNewOffer: hasNobody ? undefined : openNewOffer });

  const shown = ((): Shown => {
    if (!hasAccount || !isInShell || section === null) return "detail";
    if (isWide) return section === "market" && isList && hasNobody ? "wide list" : "both";
    return showsList ? "list" : "detail";
  })();
  const opened = useOpenedLists(shown === "detail" ? null : section);

  return (
    <>
      {hasAccount && <SkipLink onPress={focusContent} />}
      <DesktopFrame
        rail={
          hasRail && hasAccount ? (
            <Rail
              places={places}
              newOffer={
                hasNobody
                  ? null
                  : { label: t("market.newOffer"), href: "/new-offer", chosen: isNewOffer, onPress: openNewOffer }
              }
              account={{
                label: t("nav.account"),
                picture: <MyPicture size={rail === 72 ? 30 : 32} />,
                chosen: section === "account",
                href: "/account",
                onPress: () => router.navigate("/account"),
              }}
            />
          ) : null
        }
        lists={hasAccount ? opened.map((name) => ({ name, screen: screens[name] })) : []}
        open={section}
        shown={shown}
        // Also under a list that is hidden, which has to keep its height to stay where it is.
        tabBar={
          hasAccount && isInShell && !hasRail && (isTab || shown === "detail") ? <TabBar tabs={places} /> : null
        }
      >
        {children}
      </DesktopFrame>
      <Shortcuts />
    </>
  );
}
