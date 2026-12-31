import type { I18n, TextKey } from "@/i18n";
import { languageWords, paymentWords } from "@/i18n/words";
import { type ActiveFilter, type Chip, type Filters, priceLimits, type Sort } from "@/model";

export const chipKeys = {
  "buy bitcoin": "market.chips.buyBitcoin",
  "sell bitcoin": "market.chips.sellBitcoin",
  "buy things": "market.chips.buyThings",
  "sell things": "market.chips.sellThings",
  "need a service": "market.chips.needService",
  "offer a service": "market.chips.offerService",
} as const satisfies Record<Chip, TextKey>;

export const connectionKeys = {
  all: "market.filters.connection.all",
  friends: "market.filters.connection.friends",
  "friends of friends": "market.filters.connection.friendsOfFriends",
  clubs: "market.filters.connection.clubs",
} as const satisfies Record<Filters["connection"], TextKey>;

export const howKeys = {
  "in person": "common.delivery.inPerson",
  remote: "common.delivery.remote",
} as const satisfies Record<Filters["how"][number], TextKey>;

export const sortKeys = {
  newest: "market.filters.sort.newest",
  oldest: "market.filters.sort.oldest",
  "lowest price": "market.filters.sort.priceLow",
  "highest price": "market.filters.sort.priceHigh",
  "lowest premium": "market.filters.sort.premiumLow",
  "closest connection": "market.filters.sort.closest",
} as const satisfies Record<Sort, TextKey>;

const inSentence = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

const priceFilterWords = ({ t, format }: I18n, price: Filters["price"]) => {
  if (price.freeOnly) return t("market.filters.price.freeOnly");
  const { currency } = price;
  const { min, max } = priceLimits(price);
  if (min === null) return t("market.card.upTo", { max: format.money(max ?? 0, currency) });
  if (max === null) return `${t("newOffer.price.from")} ${format.money(min, currency)}`;
  return t("market.card.priceRange", { min: format.number(min), max: format.money(max, currency) });
};

/** A filter that is on, for example "Brno, within 25 km". */
export const activeFilterWords = (i18n: I18n, filter: ActiveFilter, clubName: (id: string) => string): string => {
  const { t } = i18n;
  switch (filter.type) {
    case "chip":
      return t(chipKeys[filter.chip]);
    case "search":
      return filter.search.trim();
    case "saved":
      return t("market.sections.saved");
    case "connection":
      return t(connectionKeys[filter.connection]);
    case "club":
      return clubName(filter.club);
    case "near":
      return `${filter.place.name}, ${inSentence(t("market.filters.place.distance", { km: filter.distance }))}`;
    case "price":
      return priceFilterWords(i18n, filter.price);
    case "payment":
      return paymentWords(i18n, [filter.payment]);
    case "how":
      return t(howKeys[filter.how]);
    case "language":
      return languageWords(i18n, [filter.language]);
  }
};
