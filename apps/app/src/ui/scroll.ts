import { createContext, type RefObject, use, useEffect, useEffectEvent, useRef } from "react";
import { Keyboard, type LayoutChangeEvent, Platform, type ScrollViewInstance, type ViewInstance } from "react-native";

const GAP = 8;

/** What scrolls the page or the sheet around. */
export const ScrollContext = createContext<RefObject<ScrollViewInstance | null> | null>(null);

const scrollBy = (scroll: ScrollViewInstance, distance: number) =>
  // The next letter would stop a slow scroll in a browser.
  scroll.scrollTo({ y: Math.max(0, scroll.scrollTop + distance), animated: Platform.OS !== "web" });

/** Brings a part of a form up, so that what grows below it is not behind the keyboard. */
export const scrollToTop = (scroll: ScrollViewInstance, part: ViewInstance) =>
  scrollBy(scroll, part.getBoundingClientRect().top - scroll.getBoundingClientRect().top - GAP);

/**
 * For a field, or for a field with what belongs to it. While somebody types there, all of it stays in view over the
 * keyboard. A browser does that itself.
 */
export const useInView = () => {
  const scroll = use(ScrollContext);
  const ref = useRef<ViewInstance>(null);
  const isFocused = useRef(false);
  const height = useRef(0);

  /** Without a limit the top of the part stays in view. */
  const show = (limit?: number) => {
    if (Platform.OS === "web" || !isFocused.current || !scroll?.current || !ref.current) return;
    const page = scroll.current.getBoundingClientRect();
    const part = ref.current.getBoundingClientRect();
    const hidden = part.bottom + GAP - page.bottom;
    const distance = Math.min(hidden, limit ?? part.top - GAP - page.top);
    if (distance > 0) scrollBy(scroll.current, distance);
  };
  // Before that the page is still too high to scroll so far.
  const onKeyboard = useEffectEvent(() => requestAnimationFrame(() => show()));
  useEffect(() => {
    const listener = Keyboard.addListener("keyboardDidShow", () => onKeyboard());
    return () => listener.remove();
  }, []);

  return {
    ref,
    onFocus: () => {
      isFocused.current = true;
      if (Keyboard.isVisible()) show();
    },
    onBlur: () => {
      isFocused.current = false;
    },
    onLayout: ({ nativeEvent }: LayoutChangeEvent) => {
      const grown = nativeEvent.layout.height - height.current;
      height.current = nativeEvent.layout.height;
      // Android follows the caret by itself.
      if (Platform.OS === "ios") show(grown);
    },
  };
};
