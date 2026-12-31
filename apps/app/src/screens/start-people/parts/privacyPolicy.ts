import { Linking } from "react-native";
import { useI18n } from "@/i18n";

const pages = {
  en: "https://vextr.app/privacy",
  cs: "https://vextr.app/cs/soukromi",
  sk: "https://vextr.app/sk/sukromie",
} as const;

/** Opens the page of the website, which the stores link to, too. */
export const usePrivacyPolicy = () => {
  const { language } = useI18n();
  return () => void Linking.openURL(pages[language]);
};
