import { useEffect, useState } from "react";
import { AppState } from "react-native";

/** The system takes a picture of the app for its list of open apps. */
export const useIsAway = () => {
  const [isAway, setIsAway] = useState(false);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setIsAway(state !== "active"));
    return () => subscription.remove();
  }, []);
  return isAway;
};
