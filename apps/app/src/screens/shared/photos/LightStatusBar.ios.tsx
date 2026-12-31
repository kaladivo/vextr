import { useNavigation } from "expo-router";
import { useEffect } from "react";
import { useMode } from "@/ui/theme";

/** For a page that is dark in both themes. iOS takes the colour from the page of the navigation. */
export function LightStatusBar() {
  const navigation = useNavigation();
  const mode = useMode();
  useEffect(() => {
    navigation.setOptions({ statusBarStyle: "light" });
    return () => navigation.setOptions({ statusBarStyle: mode === "dark" ? "light" : "dark" });
  }, [navigation, mode]);
  return null;
}
