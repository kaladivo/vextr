import type { Language, OfferPrice, Payment, Photo } from "../../shared";
import type { StoredMyOffer, StoredOffer } from "../state";
import { avatar, DAY, HOUR, MINUTE, now, photo } from "./make";
import { through } from "./people";
import { area } from "./places";

type Written = Partial<StoredOffer> & Pick<StoredOffer, "id" | "type" | "side" | "price" | "text" | "connections">;

function offer(written: Written): StoredOffer {
  const photos = written.photos ?? [];
  return {
    title: "",
    areas: [],
    remote: false,
    payments: ["cash"],
    languages: ["cs"],
    status: "active",
    avatar: avatar(written.id),
    age: { unit: "today" },
    saved: false,
    chatId: null,
    mine: false,
    endsAt: now() + 10 * DAY,
    hiddenBy: null,
    coolingDownUntil: null,
    ...written,
    photos,
    photo: photos[0] ?? null,
  };
}

const bitcoin = (min: string, max: string, premium: number, currency = "CZK"): OfferPrice => ({
  type: "bitcoin",
  min,
  max,
  premium,
  currency,
});
const amount = (value: string, currency = "CZK", per: "hour" | null = null): OfferPrice => ({
  type: "amount",
  amount: value,
  currency,
  per,
});
const range = (min: string, max: string, currency = "CZK"): OfferPrice => ({ type: "range", min, max, currency, per: null });

const bikePhotos: readonly Photo[] = [photo("bike"), photo("bikeFrame"), photo("bikeWheel")];

export const newOffers = (): readonly StoredOffer[] => [
  offer({
    id: "tent",
    type: "item",
    side: "sell",
    title: "Stan pro dva, 1,9 kg",
    text: "Dvakrát pod ním pršelo a zůstal suchý. Kolíky kompletní.",
    price: amount("2400"),
    connections: [through.friendOf("tomas")],
    areas: [area("Brno", 10)],
    payments: ["cash", "lightning"],
  }),
  offer({
    id: "sats-lightning",
    type: "bitcoin",
    side: "sell",
    text: "Lightning hneď, stačí prísť na stanicu.",
    price: bitcoin("20", "300", 0, "EUR"),
    connections: [through.contact("jana")],
    areas: [area("Žilina", 5)],
    payments: ["cash", "lightning"],
    languages: ["sk"],
  }),
];

export const offers = (): readonly StoredOffer[] => [
  offer({
    id: "eva-bitcoin",
    type: "bitcoin",
    side: "sell",
    text: "Kterýkoli večer po páté. Znám klidnou kavárnu u Lužánek, wifi tam funguje.",
    price: bitcoin("10000", "250000", 1),
    connections: [through.friendOf("marek"), through.contact("eva"), through.bitcoiners],
    areas: [area("Brno", 5)],
    payments: ["cash", "lightning", "onchain"],
    languages: ["cs", "sk"],
    saved: true,
  }),
  offer({
    id: "bike",
    type: "item",
    side: "sell",
    title: "Gravel kolo, velikost L",
    text: "Dvě sezóny, v říjnu po servisu. Nový řetěz, pláště ještě rok vydrží. Přijďte se projet kolem bloku.",
    price: amount("14500"),
    connections: [through.friendOf("tomas"), through.contact("eva")],
    photos: bikePhotos,
    areas: [area("Olomouc", 5)],
    payments: ["cash", "lightning"],
    languages: ["cs", "en"],
    age: { unit: "this week" },
  }),
  offer({
    id: "haircut",
    type: "service",
    side: "sell",
    title: "Strihanie u vás doma",
    text: "Dvanásť rokov v salóne a po sebe pozametám. Pánske aj detské.",
    price: amount("15", "EUR"),
    connections: [through.myNumber],
    photos: [photo("barber")],
    areas: [area("Trenčín", 25)],
    languages: ["sk", "cs"],
    age: { unit: "this week" },
  }),
  offer({
    id: "friend-buys-bitcoin",
    type: "bitcoin",
    side: "buy",
    text: "Kúpim aj po menších častiach, hocikedy.",
    price: bitcoin("0", "400", 0, "EUR"),
    connections: [through.friend],
    areas: [area("Bratislava", 10)],
    payments: ["cash", "onchain"],
    languages: ["sk"],
  }),
  offer({
    id: "boots",
    type: "item",
    side: "sell",
    title: "Lyžáky, velikost 28,5",
    text: "Modré, jedna zima, přezky drží.",
    price: amount("600"),
    connections: [through.contact("jana")],
    photos: [photo("boots")],
    areas: [area("Brno", 10)],
    age: { unit: "this week" },
  }),
  offer({
    id: "club-bitcoin",
    type: "bitcoin",
    side: "sell",
    text: "Klidně jen na zkoušku.",
    price: bitcoin("2000", "40000", 2),
    connections: [through.bitcoiners],
    areas: [area("Brno", 10)],
    payments: ["cash", "lightning"],
    age: { unit: "this week" },
    coolingDownUntil: now() + 30 * HOUR,
  }),
  offer({
    id: "translation",
    type: "service",
    side: "sell",
    title: "English proofreading",
    text: "Native speaker living in Prague. CVs, theses, websites. Send me a page and I will tell you how long it takes.",
    price: range("300", "600"),
    connections: [
      through.friendOf("tomas"),
      through.friendOf("marek"),
      through.friendOf("lucie"),
      through.friendOf("sam"),
      through.bitcoiners,
    ],
    remote: true,
    payments: ["lightning", "other"],
    languages: ["en", "cs"],
    age: { unit: "last week" },
    saved: true,
  }),
  offer({
    id: "lamp",
    type: "item",
    side: "sell",
    title: "Stolní lampa z dílny",
    text: "Funguje, nový kabel.",
    price: amount("750"),
    connections: [through.friendOf("marek"), through.friendOf("tomas"), through.contact("eva"), through.contact("jana")],
    photos: [photo("lamp")],
    areas: [area("Brno", 5), area("Praha 3, Žižkov", 5)],
    payments: ["cash", "lightning"],
    age: { unit: "last week" },
  }),
  offer({
    id: "moving-boxes",
    type: "item",
    side: "sell",
    title: "Krabice po stěhování, 30 ks",
    text: "Za odvoz. Zbyla i bublinková fólie.",
    price: { type: "free" },
    connections: [through.contact("eva"), through.contact("jana"), through.contact("lucie")],
    areas: [area("Praha 7, Holešovice", 5)],
    payments: [],
    age: { unit: "last week" },
  }),
  offer({
    id: "plumber-wanted",
    type: "service",
    side: "buy",
    title: "Hľadám inštalatéra",
    text: "Kvapká batéria v kuchyni a jeden radiátor nehreje.",
    price: { type: "ask" },
    connections: [through.friend],
    areas: [area("Nitra", 25)],
    languages: ["sk"],
    age: { unit: "last week" },
  }),
  offer({
    id: "synth",
    type: "item",
    side: "buy",
    title: "Looking for a small synth",
    text: "Volca, Pocket Operator, anything with knobs. Working or almost working.",
    price: range("0", "4000"),
    connections: [through.friendOf("sam")],
    areas: [area("Praha", 25)],
    remote: true,
    payments: ["cash", "lightning", "other"],
    languages: ["en"],
    age: { unit: "weeks", count: 2 },
  }),
  offer({
    id: "math",
    type: "service",
    side: "sell",
    title: "Doučování matematiky",
    text: "Přijímačky i vysoká škola. První hodina na zkoušku.",
    price: amount("400", "CZK", "hour"),
    connections: [through.friendOf("tomas"), through.cyclists],
    areas: [area("Jihlava", 10)],
    remote: true,
    payments: ["cash", "lightning"],
    age: { unit: "weeks", count: 2 },
  }),
  offer({
    id: "foreign-photo",
    type: "item",
    side: "sell",
    title: "Detské lyže 90 cm",
    text: "Po dvoch deťoch, viazanie nastavené.",
    price: amount("25", "EUR"),
    connections: [through.contact("jana")],
    photos: [
      { id: "asks-first", width: 640, height: 480, blurhash: photo("boots").blurhash },
      { id: "gone", width: 640, height: 480, blurhash: null },
      { id: "loading", width: 640, height: 480, blurhash: photo("lamp").blurhash },
    ],
    areas: [area("Banská Bystrica", 25)],
    languages: ["sk"],
    age: { unit: "older" },
  }),
  offer({
    id: "ended",
    type: "item",
    side: "sell",
    title: "Gauč, rozkládací",
    text: "Šedý, bez skvrn.",
    price: amount("1900"),
    connections: [through.contact("eva")],
    areas: [area("Brno", 10)],
    age: { unit: "weeks", count: 3 },
    saved: true,
    status: "ended",
  }),
  offer({
    id: "paused",
    type: "service",
    side: "sell",
    title: "Focení portrétů",
    text: "Venku nebo u mě v ateliéru.",
    price: amount("1200"),
    connections: [through.friendOf("tomas")],
    areas: [area("Olomouc", 10)],
    age: { unit: "last week" },
    saved: true,
    status: "paused",
  }),
];

const RIDES = ["Praha", "Letiště", "Brno", "Kladno", "Beroun", "Mělník"];

/** So many people saved the taxi number that its circle is shown as one row. */
export const taxiOffers = (): readonly StoredOffer[] =>
  Array.from({ length: 41 }, (_, i) =>
    offer({
      id: `taxi-${i}`,
      type: "service",
      side: "sell",
      title: `Odvoz ${RIDES[i % RIDES.length]}`,
      text: "Zavolej den předem.",
      price: amount(String(300 + ((i * 70) % 900))),
      connections: [through.contact("taxi")],
      areas: [area("Praha", 25)],
      age: { unit: i < 10 ? "today" : "this week" },
    }),
  );

export function manyOffers(count: number): readonly StoredOffer[] {
  const samples = offers().filter(({ status }) => status === "active");
  return Array.from({ length: count }, (_, i) => {
    const sample = samples[i % samples.length] as StoredOffer;
    const id = `${sample.id}-${i}`;
    return { ...sample, id, avatar: avatar(id), chatId: null, saved: false, coolingDownUntil: null };
  });
}

const total = 500;
const languages: readonly Language[] = ["cs", "sk"];
const cash: readonly Payment[] = ["cash"];

const mine = (written: Written & Partial<StoredMyOffer>): StoredMyOffer => {
  const { hiddenBy: _, coolingDownUntil: __, ...rest } = offer({ languages, ...written, mine: true });
  return {
    audience: { to: "friends of friends", clubs: [] },
    publishing: { state: "sent", at: now() - 2 * HOUR },
    ...rest,
    ...(written.audience && { audience: written.audience }),
    ...(written.publishing && { publishing: written.publishing }),
  };
};

export const myOffers = (): readonly StoredMyOffer[] => [
  mine({
    id: "my-chairs",
    type: "item",
    side: "sell",
    title: "Lyže 170 cm s vázáním",
    text: "Loni po servisu, hrany bez rzi.",
    price: amount("1200"),
    connections: [],
    photos: [photo("boots")],
    areas: [area("Brno", 10)],
    payments: ["cash", "lightning"],
    publishing: { state: "sending", sent: 340, total },
  }),
  mine({
    id: "my-bike-help",
    type: "service",
    side: "buy",
    title: "Servis přehazovačky",
    text: "Hledám někoho, kdo ji seřídí a ukáže mi to.",
    price: { type: "ask" },
    connections: [],
    areas: [area("Jihlava", 25)],
    payments: cash,
    age: { unit: "this week" },
    audience: { to: null, clubs: ["club-cyclists"] },
    publishing: { state: "some servers silent", servers: ["nos.lol", "nostr.eu.freedomrelay.dev"], isRetrying: true },
  }),
  mine({
    id: "my-bitcoin",
    type: "bitcoin",
    side: "sell",
    text: "Pracuju kousek od hlavního nádraží. Přes poledne nebo po šesté.",
    price: bitcoin("5000", "60000", 0),
    connections: [],
    areas: [area("Brno", 5)],
    payments: ["cash", "lightning"],
    age: { unit: "this week" },
    audience: { to: "friends of friends", clubs: ["club-bitcoiners"] },
  }),
  mine({
    id: "my-tutoring",
    type: "service",
    side: "sell",
    title: "Kresba pro začátečníky",
    text: "Tužka, uhel, papír mám. Skupina do čtyř lidí.",
    price: amount("250", "CZK", "hour"),
    connections: [],
    areas: [area("Brno-Lužánky", 5)],
    payments: cash,
    age: { unit: "last week" },
    audience: { to: "friends", clubs: [] },
    status: "paused",
  }),
  mine({
    id: "my-lamp",
    type: "item",
    side: "sell",
    title: "Lampa po babičce",
    text: "Potřebuje novou žárovku.",
    price: amount("400"),
    connections: [],
    photos: [photo("lamp")],
    areas: [area("Brno", 5)],
    payments: cash,
    age: { unit: "weeks", count: 2 },
    audience: { to: "friends", clubs: [] },
    status: "ended",
    endsAt: now() - DAY - 5 * MINUTE,
  }),
];
