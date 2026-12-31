import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform } from "react-native";

/** Whether the phone reads the screen aloud. A browser does not tell. */
export const useScreenReader = () => {
  const [isOn, setIsOn] = useState(false);
  useEffect(() => {
    if (Platform.OS === "web") return;
    void AccessibilityInfo.isScreenReaderEnabled().then(setIsOn);
    const listener = AccessibilityInfo.addEventListener("screenReaderChanged", setIsOn);
    return () => listener.remove();
  }, []);
  return isOn;
};
