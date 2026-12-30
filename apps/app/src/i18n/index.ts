import { createContext, createElement, type ReactNode, use } from "react";
import { createFormat, type Format } from "./format";
import { type LanguageSetting, resolveLanguage } from "./language";
import { createTranslate, type Language, type Translate } from "./translate";

export type { Copy, Plural } from "./en";
export type { Format } from "./format";
export type { LanguageSetting } from "./language";
export { keepTogether, type Language, type TextKey, type Translate } from "./translate";

export type I18n = {
  readonly language: Language;
  readonly t: Translate;
  readonly format: Format;
};

const createI18n = (language: Language): I18n => {
  const t = createTranslate(language);
  return { language, t, format: createFormat(language, t) };
};

const all: Readonly<Record<Language, I18n>> = {
  en: createI18n("en"),
  cs: createI18n("cs"),
  sk: createI18n("sk"),
};

/** Outside React, for example in a notification. Components use useI18n. */
export const i18nFor = (setting: LanguageSetting) => all[resolveLanguage(setting)];

const I18nContext = createContext<I18n>(all.en);

export function I18nProvider({
  language,
  children,
}: {
  readonly language: LanguageSetting;
  readonly children: ReactNode;
}) {
  return createElement(I18nContext.Provider, { value: i18nFor(language) }, children);
}

export const useI18n = () => use(I18nContext);
