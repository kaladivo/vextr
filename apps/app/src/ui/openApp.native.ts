import { Linking } from "react-native";

/** Rejects when no app takes the link. */
export const openApp = (link: string) => Linking.openURL(link);
