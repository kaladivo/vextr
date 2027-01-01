import { moneyOf, networksOf } from "@/model/drafts";
import type { Area, Connection, Language as OfferLanguage, OfferPrice, OfferSummary, Payment } from "@/model/shared";
import type { HiddenBy } from "@/model/market";
import type { I18n } from ".";

/** How the model is said in words. Screens use these, so that an offer reads the same on every one of them. */

const payments = {
  cash: "common.payment.cash",
  lightning: "common.payment.lightning",
  onchain: "common.payment.onChain",
  other: "common.payment.other",
} as const;

const languages = {
  cs: "market.filters.language.cs",
  sk: "market.filters.language.sk",
  en: "market.filters.language.en",
  other: "market.filters.language.other",
} as const;

export const paymentWords = ({ t, format }: I18n, items: readonly Payment[], joint?: "or") =>
  format.terms(
    items.map((payment) => t(payments[payment])),
    joint,
  );

type Paid = Pick<OfferSummary, "type" | "payments">;

/** "Cash · Lightning and on-chain" for bitcoin: how the money moves, and how the bitcoin does. */
export const offerPaymentWords = (i18n: I18n, offer: Paid, joint?: "or") =>
  [moneyOf(offer), networksOf(offer)]
    .map((some) => paymentWords(i18n, some, joint))
    .filter(Boolean)
    .join(" · ");

/** The same two questions as headings. `pays` is true for the one who gives money for the bitcoin. */
export const bitcoinQuestions = ({ t, format }: I18n, { pays, currency }: { readonly pays: boolean; readonly currency: string }) => ({
  money: t(pays ? "offerDetail.howYouPay" : "offerDetail.howYouGetPaid", { currency: format.currency(currency) }),
  network: t(pays ? "offerDetail.howYouGetBitcoin" : "offerDetail.howYouSendBitcoin"),
});

export const languageWords = ({ t, format }: I18n, items: readonly OfferLanguage[]) =>
  format.terms(items.map((language) => t(languages[language])));

/** Sells, Buys, Offers, Needs or Gives away. */
export const sideWord = ({ t }: I18n, { type, side, price }: Pick<OfferSummary, "type" | "side" | "price">) => {
  if (type === "service") return t(side === "sell" ? "common.side.offers" : "common.side.needs");
  if (price.type === "free") return t(side === "sell" ? "common.side.givesAway" : "common.side.needs");
  return t(side === "sell" ? "common.side.sells" : "common.side.buys");
};

const units = { hour: "market.card.perHour", day: "market.card.perDay", month: "market.card.perMonth" } as const;

export const priceWords = (i18n: I18n, price: OfferPrice): string => {
  const { t } = i18n;
  if (price.type === "free") return t("market.card.free");
  if (price.type === "ask") return t("market.card.makeOffer");
  const amount = amountWords(i18n, price);
  return "per" in price && price.per ? t(units[price.per], { price: amount }) : amount;
};

const amountWords = ({ t, format }: I18n, price: Exclude<OfferPrice, { type: "free" | "ask" }>) => {
  if (price.type === "amount") return format.money(Number(price.amount), price.currency);
  const [min, max] = [Number(price.min), Number(price.max)];
  if (min === max) return format.money(max, price.currency);
  if (min === 0) return t("market.card.upTo", { max: format.money(max, price.currency) });
  return t("market.card.priceRange", { min: format.number(min), max: format.money(max, price.currency) });
};

/** "1% over market" */
export const premiumWords = ({ t, format }: I18n, premium: number) => {
  if (premium === 0) return t("market.card.atMarket");
  const percent = format.number(Math.abs(premium), { decimals: 1, trim: true });
  return t(premium > 0 ? "market.card.overMarket" : "market.card.underMarket", { percent });
};

export const placeWords = (
  { t }: I18n,
  { areas, remote }: { readonly areas: readonly Area[]; readonly remote: boolean },
) => (areas.length > 0 ? areas.map(({ name }) => name).join(", ") : remote ? t("common.delivery.remote") : "");

/** How an offer reached me. */
export const offerConnectionWords = ({ t }: I18n, connection: Connection) => {
  switch (connection.via) {
    case "friend":
      return t("common.connection.directFriend");
    case "my number":
    case "unproven":
      return t("common.connection.hasYourNumber");
    case "contact":
      return t("common.connection.sharedContact", { name: connection.person.name });
    case "friend of":
      return t("common.connection.friendOfFriend", { name: connection.person.name });
    case "club":
      return t("common.connection.club", { club: connection.name });
  }
};

const pairWords = ({ t }: I18n, [first, second]: readonly Connection[]) => {
  if (first?.via === "friend of" && second?.via === "friend of")
    return t("common.connection.friendsInCommon", { first: first.person.name, second: second.person.name });
  if (first?.via === "contact" && second?.via === "contact")
    return t("common.connection.sharedContacts", { first: first.person.name, second: second.person.name });
  return null;
};

/** The number of a friend in common is not one more person. */
export const withoutDoubles = (connections: readonly Connection[]) => {
  const friends = new Set(connections.flatMap((item) => (item.via === "friend of" ? item.person.id : [])));
  return connections.filter((item) => item.via !== "contact" || !friends.has(item.person.id));
};

/** All ways an offer reached me in two lines: the closest, with up to two names, and how many `more` there are. */
export const reachWords = (i18n: I18n, connections: readonly Connection[]) => {
  const people = withoutDoubles(connections);
  const [closest] = people;
  const pair = pairWords(i18n, people);
  const rest = people.slice(pair === null ? 1 : 2);
  const more = rest.every(({ via }) => via === "contact") ? "common.connection.moreNumbers" : "common.connection.more";
  return {
    connection: pair ?? (closest ? offerConnectionWords(i18n, closest) : ""),
    more: rest.length > 0 ? i18n.t(more, { count: rest.length }) : undefined,
  };
};

/** How somebody who asked about my offer is connected to me. The proof is weaker, so the words are, too. */
export const requestConnectionWords = ({ t }: I18n, connection: Connection) => {
  switch (connection.via) {
    case "friend":
      return t("common.connection.requestDirectFriend");
    case "my number":
      return t("common.connection.hasYourNumber");
    case "contact":
      return t("common.connection.requestSharedContact", { name: connection.person.name });
    case "friend of":
      return t("common.connection.requestFriendOfFriend", { name: connection.person.name });
    case "club":
      return t("common.connection.requestClub", { club: connection.name });
    case "unproven":
      return t("common.connection.requestUnproven");
  }
};

/** For a sentence: "This is Ondřej". */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export const hiddenWords = ({ t }: I18n, by: HiddenBy) => {
  if (by === "me") return t("market.hidden.youHid");
  if (by === "my report") return t("market.hidden.youReported");
  return t("market.hidden.reportedBy", { count: by.count, reason: t(`report.shortReasons.${by.reason}`) });
};
