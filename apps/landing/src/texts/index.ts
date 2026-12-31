import { cs } from "./cs";
import { en } from "./en";
import { sk } from "./sk";

type Same<T> = { readonly [K in keyof T]: T[K] extends string ? string : Same<T[K]> };

export type Texts = Same<typeof en>;

export const languages = [
  { code: "en", name: "English", locale: "en_GB", path: "/", texts: en },
  { code: "cs", name: "Čeština", locale: "cs_CZ", path: "/cs/", texts: cs },
  { code: "sk", name: "Slovenčina", locale: "sk_SK", path: "/sk/", texts: sk },
] as const;

export type Language = (typeof languages)[number];
