import type { I18n } from "@/i18n";
import { useI18n } from "@/i18n";
import { bitcoinQuestions, languageWords, paymentWords, premiumWords } from "@/i18n/words";
import { moneyOf, networksOf, type OfferDetail, type OfferPrice, type Rate, satsFor, useRate, withPremium } from "@/model";
import { type Fact, FactTiles, PriceBreakdown } from "@/ui/OfferFacts";

type FactOffer = Pick<
  OfferDetail,
  "type" | "side" | "price" | "areas" | "payments" | "remote" | "languages" | "age" | "endsAt" | "status"
>;

const paymentFacts = (i18n: I18n, offer: FactOffer): readonly Fact[] => {
  const { price, side } = offer;
  const questions =
    price.type === "bitcoin" ? bitcoinQuestions(i18n, { pays: side === "sell", currency: price.currency }) : null;
  const facts: readonly Fact[] = [
    {
      icon: "cash",
      label: questions?.money ?? i18n.t("offerDetail.labels.payment"),
      value: paymentWords(i18n, moneyOf(offer)),
    },
    { icon: "bolt", label: questions?.network ?? "", value: paymentWords(i18n, networksOf(offer)) },
  ];
  return facts.filter(({ value }) => value !== "");
};

const factsOf = (i18n: I18n, offer: FactOffer): readonly Fact[] => {
  const { areas, remote, languages, age, endsAt, status } = offer;
  const { t, format } = i18n;
  const label = (name: "place" | "how" | "languages" | "posted" | "ends") =>
    t(`offerDetail.labels.${name}`);
  const within = (km: number) => t("market.filters.place.distance", { km });
  const [first] = areas;
  const isSameDistance = areas.every(({ distance }) => distance === first?.distance);
  const how = areas.length === 0 ? "remote" : remote ? "both" : "inPerson";
  const facts: ReadonlyArray<Fact | false | undefined> = [
    first && {
      icon: "pin",
      label: label("place"),
      value: areas
        .map(({ name, distance }) => (isSameDistance ? name : `${name}, ${within(distance).toLowerCase()}`))
        .join(", "),
      ...(isSameDistance && { note: within(first.distance) }),
    },
    ...paymentFacts(i18n, offer),
    { icon: "meet", label: label("how"), value: t(`common.delivery.${how}`) },
    languages.length > 0 && { icon: "words", label: label("languages"), value: languageWords(i18n, languages) },
    { icon: "time", label: label("posted"), value: format.age(age) },
    status !== "ended" && { icon: "calendar", label: label("ends"), value: format.day(endsAt) },
  ];
  return facts.filter((fact) => fact !== false && fact !== undefined);
};

export function OfferFactsBlock({ offer }: { readonly offer: FactOffer }) {
  return <FactTiles facts={factsOf(useI18n(), offer)} />;
}

type BitcoinPrice = Extract<OfferPrice, { type: "bitcoin" }>;

/** "0.0054 BTC", or from and to. */
export const bitcoinRange = ({ t, format }: I18n, { min, max, premium }: BitcoinPrice, perBitcoin: number) => {
  const sats = (amount: string) => satsFor(Number(amount), withPremium(perBitcoin, premium));
  const most = format.aboutBitcoin(sats(max));
  if (min === max) return most;
  if (Number(min) === 0) return t("market.card.upTo", { max: most });
  return t("market.card.priceRange", { min: format.roundBitcoin(sats(min)), max: most });
};

/** What the amounts are in bitcoin right now. */
export function BitcoinPriceBlock({ price, side }: { readonly price: BitcoinPrice; readonly side: "sell" | "buy" }) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const rate: Rate = useRate(price.currency);
  const theirs = { label: t("offerDetail.theirPrice"), value: premiumWords(i18n, price.premium) };
  if (rate.state !== "known")
    return (
      <PriceBreakdown
        lines={[theirs]}
        note={rate.state === "unknown" ? t("offerDetail.rateUnknown") : t("offerDetail.rateMoves")}
      />
    );
  const oneBitcoin = `1\u00a0BTC = ${format.money(Math.round(rate.perBitcoin), price.currency)}`;
  return (
    <PriceBreakdown
      lines={[
        {
          label: side === "sell" ? t("offerDetail.youGet") : t("offerDetail.youGive"),
          value: bitcoinRange(i18n, price, rate.perBitcoin),
        },
        theirs,
        { label: t("offerDetail.marketNow"), value: oneBitcoin },
      ]}
      note={`${format.updated(rate.at)}. ${t("offerDetail.rateMoves")}`}
    />
  );
}
