import { useI18n } from "@/i18n";
import { APPEARANCES, CURRENCIES, LANGUAGES } from "@/model";

export const PREFERENCES = { appearance: APPEARANCES, currency: CURRENCIES, language: LANGUAGES } as const;

export type PreferenceName = keyof typeof PREFERENCES;

const keys = {
  system: "system",
  light: "light",
  dark: "dark",
  CZK: "czk",
  EUR: "eur",
  USD: "usd",
  en: "en",
  cs: "cs",
  sk: "sk",
} as const satisfies Record<(typeof PREFERENCES)[PreferenceName][number], string>;

export const usePreferenceWords = () => {
  const { t } = useI18n();
  return (value: keyof typeof keys) => t(`account.preferences.${keys[value]}`);
};
