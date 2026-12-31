import { Activity, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";
import { I18nProvider, useI18n } from "@/i18n";
import { Icon } from "./Icon";
import { Logo, LogoMark } from "./Logo";
import { Badge, type Destination, Tab } from "./TabBar";
import { Text } from "./Text";
import {
  type ListName,
  type Pane,
  PaneContext,
  radius,
  ThemeProvider,
  useColours,
  useFrame,
  useMode,
  useRoom,
} from "./theme";
import { Touch } from "./Touch";

type RailProps = {
  readonly places: readonly Destination[];
  /** Null while there is nobody who could see an offer. */
  readonly newOffer: Pick<Destination, "label" | "href" | "chosen" | "onPress"> | null;
  readonly account: Pick<Destination, "label" | "href" | "chosen" | "onPress"> & { readonly picture: ReactNode };
};

/** The left edge from 600 px on: the three places, New offer, and Account at the bottom. */
export function Rail({ places, newOffer, account }: RailProps) {
  const { rail } = useFrame();
  const { isLow } = useRoom();
  const { top, bottom } = useSafeAreaInsets();
  const Item = isLow ? IconItem : rail === 72 ? TabItem : RowItem;
  const margins = isLow ? lowRail : rail === 72 ? narrowRail : wideRail;
  return (
    <View
      role="navigation"
      style={{
        width: rail,
        ...margins,
        paddingTop: margins.paddingTop + top,
        paddingBottom: margins.paddingBottom + bottom,
      }}
    >
      {!isLow && (
        <View style={rail === 72 ? styles.mark : styles.logo}>{rail === 72 ? <LogoMark size={32} /> : <Logo />}</View>
      )}
      {places.map((place) => (
        <Item key={place.icon} {...place} />
      ))}
      {newOffer && <NewOffer {...newOffer} />}
      <View style={styles.grow} />
      <Item {...account} spokenLabel={account.label} />
    </View>
  );
}

type ItemProps = Omit<Destination, "icon"> & (Pick<Destination, "icon"> | { readonly picture: ReactNode });

function RowItem({ label, spokenLabel, chosen, badge = 0, href, onPress, ...item }: ItemProps) {
  const isAccount = "picture" in item;
  const colour = chosen ? "onsoft" : isAccount ? "ink" : "ink2";
  return (
    <Touch
      href={href}
      role="link"
      aria-label={spokenLabel}
      aria-selected={chosen}
      onPress={onPress}
      background={chosen ? "soft" : "none"}
      style={[styles.row, isAccount && styles.account]}
    >
      {isAccount ? item.picture : <Icon name={item.icon} size={22} colour={colour} />}
      <Text variant="large" strong cap={1.3} colour={colour} style={styles.grow}>
        {label}
      </Text>
      {badge > 0 && <Badge count={badge} />}
    </Touch>
  );
}

function TabItem(item: ItemProps) {
  if ("icon" in item) return <Tab tab={item} role="link" style={styles.tab} />;
  const { label, spokenLabel, chosen, href, onPress, picture } = item;
  return (
    <Touch href={href} role="link" aria-label={spokenLabel} aria-selected={chosen} onPress={onPress} style={styles.tab}>
      <View style={styles.picture}>{picture}</View>
      <Text variant="tab" centred colour={chosen ? "ink" : "ink2"} numberOfLines={1}>
        {label}
      </Text>
    </Touch>
  );
}

function IconItem({ label, spokenLabel, chosen, badge = 0, href, onPress, ...item }: ItemProps) {
  return (
    <Touch
      href={href}
      role="link"
      aria-label={spokenLabel}
      aria-selected={chosen}
      onPress={onPress}
      tip={{ label }}
      background={chosen ? "soft" : "none"}
      style={styles.icon}
    >
      {"picture" in item ? item.picture : <Icon name={item.icon} size={22} colour={chosen ? "onsoft" : "ink"} />}
      {badge > 0 && (
        <View style={styles.badge}>
          <Badge count={badge} />
        </View>
      )}
    </Touch>
  );
}

function NewOffer({ label, href, chosen, onPress }: NonNullable<RailProps["newOffer"]>) {
  const { rail } = useFrame();
  const { isLow } = useRoom();
  const hasLabel = rail !== 72;
  const colour = chosen ? "onsoft" : "page";
  return (
    <Touch
      href={href}
      role="link"
      aria-label={label}
      aria-selected={chosen}
      onPress={onPress}
      {...(!hasLabel && { tip: { label, key: "N" } })}
      background={chosen ? "soft" : "ink"}
      style={[styles.newOffer, hasLabel ? styles.newOfferRow : isLow ? styles.icon : styles.newOfferSquare]}
    >
      <Icon name="plus" size={hasLabel ? 20 : 22} colour={colour} />
      {hasLabel && (
        <Text variant="large" strong cap={1.3} colour={colour}>
          {label}
        </Text>
      )}
    </Touch>
  );
}

/**
 * Without Activity a hidden list measures no height and renders all of its rows. But React 19.3 loses a context that
 * changes while the Activity is hidden, so everything that can change behind an open page is provided again inside of it.
 */
function List({
  isShown,
  pane,
  children,
}: {
  readonly isShown: boolean;
  readonly pane: Pane;
  readonly children: ReactNode;
}) {
  const mode = useMode();
  const { language } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <Activity mode={isShown ? "visible" : "hidden"}>
      <ThemeProvider mode={mode}>
        <I18nProvider language={language}>
          <SafeAreaInsetsContext value={insets}>
            <PaneContext value={pane}>
              <View style={[styles.list, { width: pane.width }]}>{children}</View>
            </PaneContext>
          </SafeAreaInsetsContext>
        </I18nProvider>
      </ThemeProvider>
    </Activity>
  );
}

/** `wide list` is a list with nothing to open, which gets all the room. */
export type Shown = "both" | "list" | "wide list" | "detail";

/**
 * Rail, lists and detail. All of them stay mounted at every width and are only hidden, so that turning a tablet or
 * pulling at a window loses no scroll position and nothing that was typed.
 */
export function DesktopFrame({
  rail,
  lists,
  open,
  shown,
  tabBar,
  children,
}: {
  readonly rail: ReactNode;
  readonly lists: ReadonlyArray<{ readonly name: ListName; readonly screen: ReactNode }>;
  readonly open: ListName | null;
  readonly shown: Shown;
  /** Under the list on a narrow window. */
  readonly tabBar: ReactNode;
  readonly children: ReactNode;
}) {
  const colours = useColours();
  const { width, main, listWidth, aloneWidth } = useFrame();
  const { isWide } = useRoom();
  const widthOf = (name: ListName) =>
    name === open && shown === "wide list" ? main : isWide ? listWidth(name) : aloneWidth;
  const left = shown === "both" && open ? listWidth(open) : 0;
  return (
    <View style={[styles.window, { backgroundColor: colours.page }]}>
      <View style={[styles.frame, { maxWidth: width }]}>
        {rail}
        <View role="main" style={styles.main}>
          <View
            nativeID={LIST_ID}
            style={[shown === "both" ? { width: left } : styles.alone, shown === "detail" && styles.hidden]}
          >
            {lists.map(({ name, screen }) => (
              <List
                key={name}
                isShown={name === open && shown !== "detail"}
                pane={{ width: widthOf(name), left: 16, right: 16, isAlone: shown !== "both", isList: true }}
              >
                {screen}
              </List>
            ))}
            {tabBar}
          </View>
          <View nativeID={DETAIL_ID} style={[styles.grow, shown.endsWith("list") && styles.hidden]}>
            <PaneContext
              value={{ width: main - left, left: left > 0 ? 8 : 16, right: 16, isAlone: left === 0, isList: false }}
            >
              {children}
            </PaneContext>
          </View>
        </View>
      </View>
    </View>
  );
}

export const LIST_ID = "list";
export const DETAIL_ID = "detail";

const wideRail = { paddingTop: 24, paddingBottom: 20, paddingHorizontal: 16, gap: 4 } as const;
const narrowRail = { paddingTop: 20, paddingBottom: 16, gap: 6, alignItems: "center" } as const;
const lowRail = { paddingTop: 8, paddingBottom: 8, gap: 4, alignItems: "center" } as const;

const styles = StyleSheet.create({
  window: { flex: 1, alignItems: "center" },
  frame: { flex: 1, width: "100%", flexDirection: "row" },
  main: { flex: 1, minWidth: 0, flexDirection: "row" },
  grow: { flex: 1, minWidth: 0 },
  alone: { flex: 1, minWidth: 0 },
  list: { flex: 1, alignSelf: "center" },
  hidden: { display: "none" },
  logo: { paddingHorizontal: 10, paddingBottom: 22, alignItems: "flex-start" },
  mark: { paddingBottom: 14 },
  row: {
    minHeight: 48,
    borderRadius: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
  },
  account: { paddingHorizontal: 10 },
  tab: { width: 64, minHeight: 56, alignItems: "center" },
  picture: { height: 32, marginBottom: 2 },
  icon: { width: 44, height: 44, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: -4, right: -2 },
  newOffer: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 },
  newOfferRow: { marginTop: 14, minHeight: 50, borderRadius: radius.button },
  newOfferSquare: { marginTop: 6, width: 48, height: 48, borderRadius: 15 },
});
