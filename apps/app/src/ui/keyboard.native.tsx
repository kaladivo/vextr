import {
  KeyboardAvoidingView,
  KeyboardChatScrollView,
  type KeyboardChatScrollViewProps,
  KeyboardController,
  KeyboardEvents,
  KeyboardProvider as Provider,
  KeyboardStickyView,
  useKeyboardState,
  useReanimatedKeyboardAnimation,
} from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { PageProps, Props } from "./keyboard";
import { space } from "./theme";

/** The preload would open a keyboard out of sight, and iOS would show the app 0.15 s later. */
export const KeyboardProvider = ({ children }: Props) => <Provider preload={false}>{children}</Provider>;

/** A page or a sheet that ends at the keyboard. */
export function KeyboardPage({ hasFooter = true, ...view }: PageProps) {
  const { bottom } = useSafeAreaInsets();
  const offset = hasFooter ? Math.min(0, space.margin - bottom) : 0;
  return <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={offset} {...view} />;
}

/** The bottom of a chat. It moves with the keyboard, and the messages of `chatScroll` move with it. */
export function OnKeyboard(view: Props) {
  const { bottom } = useSafeAreaInsets();
  return <KeyboardStickyView offset={{ opened: bottom }} {...view} />;
}

function ChatScroll(scroll: KeyboardChatScrollViewProps) {
  const { bottom } = useSafeAreaInsets();
  return <KeyboardChatScrollView offset={bottom} {...scroll} />;
}

/** For a FlashList. */
export const chatScroll = { renderScrollComponent: ChatScroll };

export const listKeyboard = { keyboardDismissMode: "on-drag" } as const;

export const useKeyboardIsOpen = () => useKeyboardState(({ isVisible }) => isVisible);
export const isKeyboardOpen = () => KeyboardController.isVisible();

/** Once it stands still, so that everything above it has its place. */
export const onKeyboardShown = (shown: () => void) => {
  const listener = KeyboardEvents.addListener("keyboardDidShow", shown);
  return () => listener.remove();
};

/** How much of the messages the keyboard covers at this moment. */
export const useCovered = () => {
  const { height } = useReanimatedKeyboardAnimation();
  const { bottom } = useSafeAreaInsets();
  return () => Math.max(0, -height.get() - bottom);
};
