import { useNavigation } from "expo-router";
import { useEffect } from "react";
import { useMode } from "@/ui/theme";

/** Around a picture that is dark in both themes. iOS takes the colour from the page of the navigation, so stay mounted to give it back. */
export function LightStatusBar({ on = true }: { readonly on?: boolean }) {
  const navigation = useNavigation();
  const mode = useMode();
  const isLight = on || mode === "dark";
  useEffect(() => navigation.setOptions({ statusBarStyle: isLight ? "light" : "dark" }), [navigation, isLight]);
  return null;
}
