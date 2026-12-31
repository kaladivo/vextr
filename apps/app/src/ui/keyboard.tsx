import type { ReactNode } from "react";
import { type LayoutChangeEvent, type StyleProp, View, type ViewStyle } from "react-native";

export type Props = { readonly style?: StyleProp<ViewStyle>; readonly children: ReactNode };

export type PageProps = Props & {
  /** False for a page that moves with the keyboard itself. */
  readonly enabled?: boolean;
  /** Has room for the system bar at its bottom, which goes under the keyboard, all but a margin. */
  readonly hasFooter?: boolean;
  readonly onLayout?: ((event: LayoutChangeEvent) => void) | undefined;
};

// A browser makes the window smaller, so everything ends at the keyboard already.
export const KeyboardProvider = ({ children }: Props) => children;
export const KeyboardPage = ({ style, onLayout, children }: PageProps) => (
  <View style={style} onLayout={onLayout}>
    {children}
  </View>
);
export const OnKeyboard = View;
export const chatScroll = {};
/** In a browser every scroll would close the keyboard, also the one to the top after the first letter of a search. */
export const listKeyboard = {};
export const useKeyboardIsOpen = () => false;
export const isKeyboardOpen = () => false;
export const onKeyboardShown = (_shown: () => void) => () => {};
export const useCovered = () => () => 0;
