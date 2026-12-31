import Constants from "expo-constants";
import { Linking, Platform } from "react-native";

const { ios, android } = Constants.expoConfig ?? {};

const store = Platform.select({
  ios: ios?.appStoreUrl,
  android: android?.package && `market://details?id=${android.package}`,
});

/** Leads to the new version. Undefined while the app is in no store. */
export const update =
  Platform.OS === "web" ? () => location.reload() : store ? () => void Linking.openURL(store) : undefined;
