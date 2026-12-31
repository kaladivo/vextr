import { createContext, type ReactNode, type RefObject, use, useRef } from "react";
import {
  Platform,
  ScrollView,
  type ScrollViewInstance,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { space, useColours, usePane, useRoom } from "./theme";
import { KeyboardPage } from "./keyboard";
import { ScrollContext } from "./scroll";

/** Text and forms do not get wider than this on a large screen. */
const COLUMN = 560;

/** The lowest part of a header is free and lies over the page. A list of its own starts with this much room. */
export const UNDER_HEADER = space.tight - space.seam;

/** For the header of a page that has more than one column. */
export const overPage = { zIndex: 1 } as const;
export const underHeader = { marginTop: -UNDER_HEADER } as const;

/** Above a page beside the rail. */
export const usePageTop = () => {
  const { hasRail, isLow } = useRoom();
  return hasRail && !isLow ? 16 : 0;
};

/** Called when a page has its place. The first one ends the opening of the app. */
export const PageShown = createContext<(() => void) | undefined>(undefined);

/**
 * A page: header, a middle that scrolls, and buttons that stay in view, also over the keyboard. For a page with a list
 * of its own, set `scrolls` to false and put the list in as the only child. It starts with `UNDER_HEADER`.
 */
export function Screen({
  header,
  footer,
  children,
  scrolls = true,
  wide = false,
  maxWidth = COLUMN,
  beside = false,
  centred = false,
  isChat = false,
  contentStyle,
  scrollRef,
}: {
  readonly header?: ReactNode;
  readonly footer?: ReactNode;
  readonly children: ReactNode;
  readonly scrolls?: boolean;
  /** Uses the whole width of a large screen. */
  readonly wide?: boolean;
  /** For a page in columns. */
  readonly maxWidth?: number;
  /** Starts at the left edge instead of the middle. A page next to its list does it by itself. */
  readonly beside?: boolean;
  /** In the middle of the height of a wide screen. */
  readonly centred?: boolean;
  /** Moves its messages and its composer with the keyboard itself. */
  readonly isChat?: boolean;
  readonly contentStyle?: StyleProp<ViewStyle>;
  readonly scrollRef?: RefObject<ScrollViewInstance | null>;
}) {
  const own = useRef<ScrollViewInstance>(null);
  const scroll = scrollRef ?? own;
  const onShown = use(PageShown);
  const colours = useColours();
  const insets = useSafeAreaInsets();
  const { hasRail, isLow } = useRoom();
  const { left, right, isAlone, isList } = usePane();
  const margins = left === right ? { paddingHorizontal: left } : { paddingLeft: left, paddingRight: right };
  // Alone in the window the margins count, beside a list they come on top.
  const widest = isAlone ? maxWidth : maxWidth + left + right;
  const column = !wide && !isList && [styles.column, { maxWidth: widest }, (beside || !isAlone) && styles.beside];
  const top = usePageTop();
  const hasHeader = Boolean(header);
  const topScrolls = scrolls && !hasHeader;
  // A browser has no status bar, and a picture without a header must not touch the edge.
  const topOfContent = hasRail ? top : Math.max(0, 12 - insets.top);
  const bottom = Math.max(insets.bottom, isLow ? 8 : space.margin);
  const hasFooter = Boolean(footer);
  return (
    <KeyboardPage
      enabled={!isChat}
      hasFooter={hasFooter}
      onLayout={onShown}
      style={[
        styles.screen,
        centred && hasRail && styles.centred,
        { backgroundColor: colours.page, paddingTop: insets.top + (topScrolls ? 0 : top) },
      ]}
    >
      {hasHeader && <View style={[overPage, column]}>{header}</View>}
      {scrolls ? (
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={Platform.OS === "web" && hasRail}
          style={[hasHeader && underHeader, hasRail && [scrolling, (centred || hasFooter) && styles.hugsContent]]}
          contentContainerStyle={[
            margins,
            column,
            {
              paddingTop: hasHeader ? UNDER_HEADER : topOfContent,
              paddingBottom: !hasFooter ? bottom : isLow ? 18 : 22,
            },
            contentStyle,
          ]}
        >
          <ScrollContext value={scroll}>{children}</ScrollContext>
        </ScrollView>
      ) : (
        <View style={[styles.fill, hasHeader && underHeader, column]}>{children}</View>
      )}
      {hasFooter && (
        <View style={[styles.footer, margins, column, { paddingBottom: bottom, backgroundColor: colours.page }]}>
          {footer}
        </View>
      )}
    </KeyboardPage>
  );
}

/** The scrollbar has its own place, so that nothing moves when it comes. */
const scrolling = Platform.select({ web: { scrollbarGutter: "stable" } as object });

const styles = StyleSheet.create({
  screen: { flex: 1 },
  centred: { justifyContent: "center" },
  fill: { flex: 1 },
  column: { width: "100%", alignSelf: "center" },
  beside: { alignSelf: "flex-start" },
  // The buttons follow the content, so that the mouse does not travel to the bottom of a tall window.
  hugsContent: { flexGrow: 0, flexShrink: 1 },
  footer: { paddingTop: space.seam, gap: 8 },
});
