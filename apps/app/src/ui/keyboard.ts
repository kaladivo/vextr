import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const [SHOW, HIDE] =
  Platform.OS === "ios"
    ? (["keyboardWillShow", "keyboardWillHide"] as const)
    : (["keyboardDidShow", "keyboardDidHide"] as const);

// A KeyboardAvoidingView does not know about a keyboard that was open before it.
const heightNow = () => (Platform.OS === "web" ? 0 : (Keyboard.metrics()?.height ?? 0));

/** How much the keyboard covers at the bottom of the window. A browser makes the window smaller instead. */
export const useKeyboardHeight = () => {
  const { bottom } = useSafeAreaInsets();
  const [height, setHeight] = useState(heightNow);
  useEffect(() => {
    const listeners = [
      Keyboard.addListener(SHOW, (event) => {
        Keyboard.scheduleLayoutAnimation(event);
        setHeight(event.endCoordinates.height);
      }),
      Keyboard.addListener(HIDE, (event) => {
        Keyboard.scheduleLayoutAnimation(event);
        setHeight(0);
      }),
    ];
    return () => {
      for (const listener of listeners) listener.remove();
    };
  }, []);
  // Android counts from the top of the system bar.
  return height > 0 && Platform.OS === "android" ? height + bottom : height;
};

export const useKeyboardIsOpen = () => useKeyboardHeight() > 0;
