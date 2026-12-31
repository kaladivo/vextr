import { SplashScreen } from "expo-router";

void SplashScreen.preventAutoHideAsync();

export const hideSplash = () => void SplashScreen.hideAsync();
