import { useEffect, useEffectEvent } from "react";
import { BackHandler, Platform } from "react-native";

/** The back button and the back gesture of Android, instead of leaving the page. */
export const useAndroidBack = (onBack: () => void, isActive = true) => {
  const goBack = useEffectEvent(onBack);
  useEffect(() => {
    if (Platform.OS !== "android" || !isActive) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      goBack();
      return true;
    });
    return () => subscription.remove();
  }, [isActive]);
};
