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

/** "Friends of friends", or the clubs when it goes only there. */
export const audienceWords = (
  { t, format }: I18n,
  { to, clubs }: Pick<Audience, "to"> & { readonly clubs: readonly string[] },
) =>
  to === null ? t("common.connection.club", { club: format.list(clubs) }) : t(`newOffer.audience.${reaches[to]}.label`);

export const clubNames = ({ clubs }: Audience) => clubs.map(({ name }) => name);
