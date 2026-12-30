import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";

const [SHOW, HIDE] =
  Platform.OS === "ios"
    ? (["keyboardWillShow", "keyboardWillHide"] as const)
    : (["keyboardDidShow", "keyboardDidHide"] as const);

/** The keyboard covers the home indicator, so its space is not needed then. */
export const useKeyboardIsOpen = () => {
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    const listeners = [
      Keyboard.addListener(SHOW, () => setIsOpen(true)),
      Keyboard.addListener(HIDE, () => setIsOpen(false)),
    ];
    return () => {
      for (const listener of listeners) listener.remove();
    };
  }, []);
  return isOpen;
};
