import pictures from "@/model/demo/data/pictures.json";
import { cast } from "@/ui/art/cast";
import type { OfferCardProps } from "@/ui/OfferCard";
import type { PhotoSource } from "@/ui/Photo";
import type { TermLine } from "@/ui/chat/Trade";

/** The people and offers of the drawings, so that the two can be compared. */
export const photos = {
  bike: pictures.bike satisfies PhotoSource,
  tereza: pictures.tereza satisfies PhotoSource,
  ondrej: pictures.ondrej satisfies PhotoSource,
  club: pictures.bitcoiners satisfies PhotoSource,
  cyclists: pictures.cyclists satisfies PhotoSource,
};

export const offers = {
  bitcoin: {
    look: cast.greenBobble,
    connection: "You both have Eva's number",
    more: "+2 more",
    side: "sell",
    type: "bitcoin",
    sideLabel: "Sells",
    price: "10\u00a0000\u00a0– 250\u00a0000\u00a0Kč",
    rate: "1\u00a0% over market",
    text: "Kterýkoli večer po páté. Znám klidnou kavárnu u Lužánek.",
    place: "Brno · Cash",
    age: "Today",
  },
  bike: {
    look: cast.redHelmet,
    connection: "Also a friend of Tomáš",
    more: "+1 more",
    side: "sell",
    type: "item",
    sideLabel: "Sells",
    price: "14\u00a0500\u00a0Kč",
    title: "Gravel kolo, velikost L",
    text: "Dvě sezóny, nový řetěz.",
    photo: photos.bike,
    place: "Olomouc · Cash and Lightning",
    age: "This week",
  },
  haircut: {
    look: cast.mossCrop,
    connection: "Has your number",
    side: "sell",
    type: "service",
    sideLabel: "Offers",
    price: "15\u00a0€",
    title: "Strihanie u vás doma",
    text: "Dvanásť rokov v salóne a po sebe pozametám.",
    place: "Trenčín · Cash",
    age: "This week",
  },
  wanted: {
    look: cast.stoneCurls,
    connection: "Je nebo má číslo: Bartoloměj Nekonečný-Dlouhovlasý",
    side: "buy",
    type: "service",
    sideLabel: "Needs",
    price: "Make an offer",
    title: "Servis vidlice",
    text: "Hledám někoho, kdo to umí.",
    place: "Brno · Cash",
    age: "Last week",
  },
} as const satisfies Record<string, OfferCardProps>;

export const terms: readonly TermLine[] = [
  {
    term: "amount",
    label: "Amount",
    value: "10\u00a0000\u00a0Kč",
    note: "1\u00a0% over market, about\u00a00.0054\u00a0BTC",
    changed: false,
  },
  { term: "place", label: "Place", value: "Kavárna u\u00a0Lužánek", changed: false },
  { term: "time", label: "Time", value: "Mon 4\u00a0Jan, 17:30", changed: true, was: "17:00" },
  { term: "payment", label: "Payment", value: "Cash and Lightning", changed: false },
];
