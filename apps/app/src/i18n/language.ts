import { getLocales } from "expo-localization";
import { copies, type Language } from "./translate";

export type LanguageSetting = Language | "system";

const isLanguage = (code: string | null): code is Language => code !== null && Object.hasOwn(copies, code);

export const resolveLanguage = (setting: LanguageSetting): Language =>
  setting === "system"
    ? (getLocales()
        .map((locale) => locale.languageCode)
        .find(isLanguage) ?? "en")
    : setting;
