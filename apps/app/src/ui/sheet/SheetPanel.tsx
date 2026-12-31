import { createContext, type ReactNode, use, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import {
  Keyboard,
  type LayoutChangeEvent,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { useI18n } from "@/i18n";
import { IconButton } from "../IconButton";
import { OwnCorners } from "../Joined";
import { KeyboardPage } from "../keyboard";
import { ScrollContext } from "../scroll";
import { Text } from "../Text";
import { PaneContext, radius, SheetTheme, space, useColours, useRoom } from "../theme";
import { useMoreBelow } from "../useMoreBelow";
import { useRemoval } from "./removal";

export type SheetContent = {
  readonly title: string;
  /** The title is what a person wrote, so it gets the letters of a text and two lines at most. */
  readonly quoted?: boolean;
  /** A paragraph below the title. */
  readonly intro?: string;
  readonly children?: ReactNode;
  /** Buttons that stay in view. */
  readonly footer?: ReactNode;
  /** As high as `useSheetArtHeight` says. Large text takes it away. */
  readonly art?: ReactNode;
  /** Instead of `art` beside the text of a dialog, from 768 px on. It fills `artWidth` and the whole height. */
  readonly sideArt?: ReactNode;
  readonly artWidth?: number;
  /**
   * Of the whole dialog, from 600 px on: 440 for a short question, 560 for a form. Without it 480, or 760 with
   * `sideArt`.
   */
  readonly width?: number;
  /** Next to the title, for example "Clear all". */
  readonly tool?: ReactNode;
};

/** For a picture above the text of a sheet. */
export const useSheetArtHeight = () => {
  const { hasRail, isShort } = useRoom();
  if (hasRail) return 216;
  return isShort ? 96 : 156;
};

type Close = (then?: () => void) => void;

const CloseContext = createContext<Close>((then) => then?.());

/** Slides the sheet away and then does what is given. For buttons inside a sheet. */
export const useCloseSheet = () => use(CloseContext);

const UP = { duration: 280, easing: Easing.out(Easing.cubic) };
const DOWN = { duration: 200, easing: Easing.out(Easing.quad) };
const STILL = { duration: 160 };
const DIALOG_WIDTH = 480;
const SIDE_DIALOG_WIDTH = 760;
const SIDE_ART_WIDTH = 300;
const DIALOG_MARGIN = 20;
const DIALOG_GAP = 24;
const DIALOG_SHIFT = 24;
const CLOSING_DISTANCE = 90;
const CLOSING_SPEED = 900;

const useSlide = (onClosed: () => void) => {
  const isStill = useReducedMotion();
  const { hasRail } = useRoom();
  /** 0 is away, 1 is in place. */
  const progress = useSharedValue(0);
  const height = useSharedValue(0);
  const drag = useSharedValue(0);
  const isGone = useRef(false);

  const remove = useCallback(() => {
    if (isGone.current) return false;
    isGone.current = true;
    onClosed();
    return true;
  }, [onClosed]);
  useRemoval(remove);

  const close: Close = useCallback(
    (then) => {
      const finish = () => {
        if (remove()) then?.();
      };
      progress.set(
        withTiming(0, isStill ? STILL : DOWN, (finished) => {
          if (finished) scheduleOnRN(finish);
        }),
      );
    },
    [isStill, progress, remove],
  );

  const onLayout = (event: LayoutChangeEvent) => {
    const isFirst = height.get() === 0;
    height.set(event.nativeEvent.layout.height);
    if (isFirst) progress.set(withTiming(1, isStill ? STILL : UP));
  };

  const pan = usePanGesture({
    enabled: !hasRail,
    activeOffsetY: 8,
    onUpdate: (event) => {
      drag.set(Math.max(0, event.translationY));
    },
    onDeactivate: (event) => {
      if (event.translationY > CLOSING_DISTANCE || event.velocityY > CLOSING_SPEED) scheduleOnRN(close);
      else drag.set(withTiming(0, DOWN));
    },
  });

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: progress.get() * interpolate(drag.get(), [0, Math.max(1, height.get())], [1, 0], "clamp"),
  }));
  const sheetStyle = useAnimatedStyle(() => {
    const away = 1 - progress.get();
    if (isStill) return { opacity: progress.get(), transform: [{ translateY: drag.get() }] };
    if (hasRail) return { opacity: progress.get(), transform: [{ translateY: away * DIALOG_SHIFT }] };
    return {
      // Hidden until its height is known, or it would flash in place.
      opacity: height.get() === 0 ? 0 : 1,
      transform: [{ translateY: away * height.get() + drag.get() }],
    };
  });

  return { close, onLayout, pan, scrimStyle, sheetStyle };
};

/** The sheet itself with its scrim. Use Sheet or SheetScreen, which place it. */
export function SheetPanel({
  content: { children, ...content },
  isOpen,
  onClosed,
  portal: Portal,
}: {
  readonly content: SheetContent;
  /** Turning it off slides the sheet away. */
  readonly isOpen: boolean;
  readonly onClosed: () => void;
  readonly portal: (props: { readonly children: ReactNode; readonly onRequestClose: () => void }) => ReactNode;
}) {
  const { close, ...slide } = useSlide(onClosed);
  const requestClose = useCallback(() => close(), [close]);
  useEffect(() => {
    if (!isOpen) close();
  }, [close, isOpen]);
  // Before a field of the sheet itself gets the focus, which a browser gives earlier.
  useLayoutEffect(() => {
    if (Platform.OS !== "web") Keyboard.dismiss();
  }, []);
  return (
    <Portal onRequestClose={requestClose}>
      <SheetTheme>
        <CloseContext value={close}>
          <OwnCorners>
            <SheetBody {...slide} close={requestClose} {...content}>
              {children}
            </SheetBody>
          </OwnCorners>
        </CloseContext>
      </SheetTheme>
    </Portal>
  );
}

/** Something typed would be lost, so only the cross and Escape close it then. */
const hasTyped = () =>
  Platform.OS === "web" &&
  [...document.querySelectorAll<HTMLInputElement>("[aria-modal=true] :is(input, textarea)")].some(
    ({ value }) => value !== "",
  );

function SheetBody({
  title,
  quoted = false,
  intro,
  children,
  footer,
  art,
  sideArt,
  artWidth = SIDE_ART_WIDTH,
  width: wantedWidth,
  tool,
  close,
  onLayout,
  pan,
  scrimStyle,
  sheetStyle,
}: SheetContent & Omit<ReturnType<typeof useSlide>, "close"> & { readonly close: () => void }) {
  const { t } = useI18n();
  const colours = useColours();
  const { isWide, hasRail, isLow, hidesArt } = useRoom();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { hasMore, scrollProps } = useMoreBelow();
  const scroll = useRef<ScrollViewInstance>(null);

  const artHeight = useSheetArtHeight();
  const side = isWide && !hidesArt ? sideArt : undefined;
  const picture = hidesArt || side !== undefined ? undefined : art;
  const top = hasRail ? picture : undefined;
  const inHead = hasRail ? undefined : picture;

  const usualWidth = side === undefined ? DIALOG_WIDTH : SIDE_DIALOG_WIDTH;
  // The width of a dialog with a picture beside the text means nothing without the picture.
  const isWithout = sideArt !== undefined && side === undefined;
  const dialogWidth = Math.min((!isWithout && wantedWidth) || usualWidth, window.width - 32);
  const gap = hasRail && !isLow ? DIALOG_GAP : space.tight;
  const cross = <IconButton icon="close" label={t("common.actions.close")} onPress={close} />;
  const pane = hasRail
    ? {
        width: dialogWidth - (side === undefined ? 0 : artWidth),
        left: DIALOG_MARGIN,
        right: DIALOG_MARGIN,
        isAlone: true,
        isList: false,
      }
    : null;

  return (
    <KeyboardPage style={[styles.window, hasRail && styles.dialogWindow, { paddingTop: insets.top + gap }]}>
      <Animated.View
        // The cross says the same to a screen reader and to a keyboard.
        aria-hidden
        onStartShouldSetResponder={() => true}
        onResponderRelease={() => {
          if (!hasRail || !hasTyped()) close();
        }}
        style={[StyleSheet.absoluteFill, { backgroundColor: colours.scrim }, scrimStyle]}
      >
        <View testID="status-bar" />
      </Animated.View>
      <Animated.View
        onLayout={onLayout}
        role="dialog"
        aria-label={title}
        accessibilityViewIsModal
        style={[
          styles.sheet,
          hasRail && [styles.dialog, { width: dialogWidth, marginBottom: gap }],
          isLow && styles.lowDialog,
          side !== undefined && styles.beside,
          { backgroundColor: colours.page },
          sheetStyle,
        ]}
      >
        {/* The keyboard of iOS lets through what is behind it. */}
        {!hasRail && <View style={[styles.below, { height: window.height, backgroundColor: colours.page }]} />}
        {side !== undefined && (
          <View style={[styles.art, { width: artWidth, backgroundColor: colours.art }]}>{side}</View>
        )}
        {top !== undefined && (
          <View style={[styles.art, { height: artHeight, backgroundColor: colours.art }]}>{top}</View>
        )}
        <View
          key="body"
          style={[
            styles.body,
            hasRail ? styles.dialogBody : { paddingBottom: Math.max(insets.bottom, space.margin) },
            isLow && styles.lowBody,
            side !== undefined && styles.bodyBeside,
          ]}
        >
          <GestureDetector gesture={pan}>
            <View>
              {inHead !== undefined && (
                <View style={[styles.artInHead, { height: artHeight, backgroundColor: colours.art }]}>
                  {inHead}
                  <View style={styles.crossOnArt}>{cross}</View>
                </View>
              )}
              <View style={[styles.head, isLow && styles.lowHead]}>
                <View style={styles.title}>
                  {quoted ? (
                    <Text variant="large" strong level={1} numberOfLines={2}>
                      {title}
                    </Text>
                  ) : (
                    <Text variant={isLow ? "page" : "heading"}>{title}</Text>
                  )}
                </View>
                {tool}
                {inHead === undefined && cross}
              </View>
            </View>
          </GestureDetector>
          <ScrollView
            ref={scroll}
            {...scrollProps}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "android" ? "on-drag" : "interactive"}
            showsVerticalScrollIndicator={hasRail}
            bounces={false}
            style={styles.middle}
          >
            {intro !== undefined && (
              <Text variant="large" colour="ink2" style={styles.intro}>
                {intro}
              </Text>
            )}
            <ScrollContext value={scroll}>
              <PaneContext value={pane}>{children}</PaneContext>
            </ScrollContext>
          </ScrollView>
          {footer !== undefined && (
            <View
              {...(isLow && { dataSet: { buttons: "row" } })}
              style={[
                styles.footer,
                isLow && styles.lowFooter,
                { borderColor: hasMore ? colours.raised : "transparent" },
              ]}
            >
              {footer}
            </View>
          )}
        </View>
      </Animated.View>
    </KeyboardPage>
  );
}

const styles = StyleSheet.create({
  window: { flex: 1, justifyContent: "flex-end" },
  dialogWindow: { justifyContent: "center", alignItems: "center" },
  sheet: { width: "100%", flexShrink: 1, minHeight: 0, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet },
  below: { position: "absolute", top: "100%", left: 0, right: 0 },
  dialog: { borderRadius: radius.art, overflow: "hidden" },
  lowDialog: { borderRadius: radius.card },
  beside: { flexDirection: "row" },
  body: { flexShrink: 1, minHeight: 0, paddingTop: space.margin, paddingHorizontal: space.margin },
  dialogBody: { paddingTop: DIALOG_MARGIN, paddingHorizontal: DIALOG_MARGIN, paddingBottom: DIALOG_MARGIN },
  lowBody: { paddingTop: 10, paddingHorizontal: space.margin, paddingBottom: 12 },
  bodyBeside: { flex: 1, minWidth: 0 },
  art: { overflow: "hidden", alignItems: "center", justifyContent: "flex-end", flexShrink: 0 },
  artInHead: { borderRadius: 24, overflow: "hidden", alignItems: "center", marginBottom: 12 },
  crossOnArt: { position: "absolute", top: 2, right: 2 },
  head: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    marginTop: -4,
    marginBottom: 4,
    marginLeft: 4,
    marginRight: -6,
  },
  lowHead: { marginTop: 0, marginBottom: 0 },
  title: { flex: 1, minWidth: 0 },
  middle: { flexGrow: 0, flexShrink: 1 },
  intro: { marginHorizontal: 4, marginBottom: 12 },
  footer: { borderTopWidth: 2, paddingTop: 10, gap: 0 },
  lowFooter: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8, paddingTop: 6 },
});
