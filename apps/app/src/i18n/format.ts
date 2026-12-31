import { type NumberOptions, number } from "./number";
import type { Age, Seconds } from "@/model/shared";
import type { Language, Translate } from "./translate";

const NBSP = "\u00a0";
const SATS_PER_BTC = 100_000_000;

const symbols: Readonly<Record<string, string>> = {
  CZK: "Kč",
  EUR: "€",
  USD: "$",
};

const weekdays: Readonly<Record<Language, readonly string[]>> = {
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  cs: ["ne", "po", "út", "st", "čt", "pá", "so"],
  sk: ["ne", "po", "ut", "st", "št", "pi", "so"],
};

const joints = {
  en: { and: "and ", or: "or " },
  cs: { and: `a${NBSP}`, or: "nebo " },
  sk: { and: `a${NBSP}`, or: "alebo " },
};

const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

/** Names that keep their capital letter in the middle of a sentence. */
const properNames = /^(Lightning|Czech|Slovak|English)/;

const ages = {
  today: "common.age.today",
  "this week": "common.age.thisWeek",
  "last week": "common.age.lastWeek",
  older: "common.age.older",
} as const;

const toDate = (at: Seconds) => new Date(at * 1000);
const nowInSeconds = () => Math.floor(Date.now() / 1000);

export const createFormat = (language: Language, t: Translate) => {
  const formatNumber = (value: number, options?: NumberOptions) => number(language, value, options);

  const money = (amount: number, currency: string) => `${formatNumber(amount)}${NBSP}${symbols[currency] ?? currency}`;

  const bitcoin = (sats: number) => `${formatNumber(sats / SATS_PER_BTC, { decimals: 8, trim: true })}${NBSP}BTC`;

  const roundBitcoin = (sats: number) => {
    const btc = sats / SATS_PER_BTC;
    const decimals = btc > 0 ? Math.min(8, Math.max(3, Math.ceil(-Math.log10(btc)) + 1)) : 0;
    return formatNumber(btc, { decimals, trim: true });
  };

  const list = (items: readonly string[], joint: "and" | "or" = "and") => {
    const last = items.at(-1) ?? "";
    if (items.length < 2) return last;
    return `${items.slice(0, -1).join(", ")} ${joints[language][joint]}${last}`;
  };

  const time = (at: Seconds) => {
    const date = toDate(at);
    return `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
  };

  const day = (at: Seconds) => {
    const date = toDate(at);
    return language === "en"
      ? `${date.getDate()}${NBSP}${months[date.getMonth()]}`
      : `${date.getDate()}.${NBSP}${date.getMonth() + 1}.`;
  };

  const weekday = (at: Seconds) => weekdays[language][toDate(at).getDay()];

  return {
    number: formatNumber,
    money,
    /** Kč */
    currency: (currency: string) => symbols[currency] ?? currency,
    /** An exact amount: 0.00542345 BTC. */
    bitcoin,
    /** Rounded for reading: 0.0054 BTC or 0.134 BTC. */
    aboutBitcoin: (sats: number) => `${roundBitcoin(sats)}${NBSP}BTC`,
    /** The same without the unit, for a range or for text that has the unit. */
    roundBitcoin,
    /** 17:38 */
    time,
    /** 9 Jan, 9. 1. */
    day,
    /** Mon 17:30 */
    weekdayTime: (at: Seconds) => `${weekday(at)}${NBSP}${time(at)}`,
    /** Mon 4 Jan, 17:30 */
    dayTime: (at: Seconds) => `${weekday(at)} ${day(at)}${language === "en" ? "," : ""} ${time(at)}`,
    /** In a list of chats: the time today, the day this year, the day and the year before that. */
    when: (at: Seconds, now = nowInSeconds()) => {
      const [then, today] = [toDate(at), toDate(now)];
      if (then.toDateString() === today.toDateString()) return time(at);
      return then.getFullYear() === today.getFullYear() ? day(at) : `${day(at)} ${then.getFullYear()}`;
    },
    /** Offers have only a coarse age. An exact time would say more about the author than it should. */
    age: (age: Age) => (age.unit === "weeks" ? t("common.age.weeksAgo", { count: age.count }) : t(ages[age.unit])),
    /** "Updated 3 min ago" */
    updated: (at: Seconds, now = nowInSeconds()) => {
      const minutes = Math.floor((now - at) / 60);
      if (minutes < 1) return t("newOffer.price.rateAge.justNow");
      return minutes < 60
        ? t("newOffer.price.rateAge.minutesAgo", { count: minutes })
        : t("newOffer.price.rateAge.hoursAgo", { count: Math.floor(minutes / 60) });
    },
    /** name, photo and phone */
    list,
    /** Cash and bank transfer. Labels after the first one lose their capital letter. */
    terms: (labels: readonly string[], joint?: "and" | "or") =>
      list(
        labels.map((label, index) =>
          index === 0 || properNames.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1),
        ),
        joint,
      ),
  };
};

export type Format = ReturnType<typeof createFormat>;
