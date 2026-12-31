import type { I18n } from "@/i18n";
import type { Audience, OfferType, Side } from "@/model";

const summaries = {
  bitcoin: { sell: "haveBitcoin", buy: "wantBitcoin" },
  item: { sell: "haveThing", buy: "wantThing" },
  service: { sell: "haveService", buy: "wantService" },
} as const;

/** "Selling bitcoin" */
export const summaryWords = ({ t }: I18n, type: OfferType, side: Side) =>
  t(`newOffer.summary.${summaries[type][side]}`);

const reaches = { friends: "friends", "friends of friends": "friendsOfFriends" } as const;

/** Its only club was left. */
export const goesToNobody = ({ to, clubs }: Audience) => to === null && clubs.length === 0;

/** "Friends + Cyklo Vysočina", or only the clubs when it goes nowhere else. */
export const audienceWords = (
  { t, format }: I18n,
  { to, clubs }: Pick<Audience, "to"> & { readonly clubs: readonly string[] },
) => {
  if (to === null && clubs.length === 0) return t("newOffer.audience.toNobody");
  if (to === null) return t("common.connection.club", { club: format.list(clubs) });
  const [club, ...others] = clubs;
  const more = others.length > 0 ? t("newOffer.audience.clubsCount", { count: clubs.length }) : club;
  return [t(`newOffer.audience.${reaches[to]}.label`), more].filter(Boolean).join(" + ");
};

export const clubNames = ({ clubs }: Audience) => clubs.map(({ name }) => name);
