import type { PriceDraft } from "@/model/drafts";
import type { Picture } from "@/model/demo/data/make";
import type { OfferType, Payment, Side } from "@/model/shared";

export const LANGUAGES = ["cs", "sk", "en"] as const;
export type Tongue = (typeof LANGUAGES)[number];

type Price = Partial<Pick<PriceDraft, "mode" | "amount" | "min" | "max" | "per" | "premium">>;
export type OfferText = {
  readonly type: OfferType;
  readonly side: Side;
  readonly title: string;
  readonly text: string;
  readonly price: Price;
  readonly payments: readonly Payment[];
  readonly photos: readonly Picture[];
  readonly remote: boolean;
};

const cash = (amount: number): Price => ({ mode: "amount", amount: String(amount) });
const hourly = (amount: number): Price => ({ ...cash(amount), per: "hour" });
const between = (min: number, max: number): Price => ({ mode: "range", min: String(min), max: String(max) });
const free: Price = { mode: "free" };
const ask: Price = { mode: "ask" };

type Extra = Partial<Pick<OfferText, "photos" | "payments" | "remote">>;
const listing =
  (type: "item" | "service", side: Side) =>
  (title: string, text: string, price: Price, { photos = [], payments = price === free ? [] : ["cash", "lightning"], remote = false }: Extra = {}): OfferText => ({
    type, side, title, text, price, payments, photos, remote,
  });
const [sell, want, offer, need] = [listing("item", "sell"), listing("item", "buy"), listing("service", "sell"), listing("service", "buy")];
const bitcoin = (side: Side, text: string, min: number, max: number, premium: number, networks: readonly Payment[] = ["lightning"]): OfferText => ({
  type: "bitcoin", side, title: "", text, price: { ...between(min, max), premium }, payments: ["cash", ...networks], photos: [], remote: false,
});

/** Prices are in the currency of `TONGUES`. */
export const OFFERS: Readonly<Record<Tongue, readonly OfferText[]>> = {
  cs: [
    bitcoin("sell", "Kterýkoli večer po páté, znám klidnou kavárnu kousek od nádraží.", 2000, 50000, 1, ["lightning", "onchain"]),
    bitcoin("sell", "Klidně i jen na zkoušku. S peněženkou poradím.", 500, 10000, 2),
    bitcoin("buy", "Beru pravidelně jednou za měsíc, hotovost mám u sebe.", 5000, 80000, 0, ["onchain"]),
    sell("Gravel kolo, velikost L", "Dvě sezóny, v říjnu po servisu. Pláště ještě rok vydrží. Přijďte se projet kolem bloku.", cash(14500), { photos: ["bike", "bikeFrame", "bikeWheel"] }),
    sell("Lyžáky, velikost 28,5", "Modré, jedna zima, přezky drží.", cash(600), { photos: ["boots"] }),
    sell("Stolní lampa z dílny", "Funguje, nový kabel. Stínidlo má dole malý škrábanec.", cash(750), { photos: ["lamp"] }),
    sell("Krabice po stěhování, 30 ks", "Za odvoz. Zbyla i bublinková fólie.", free),
    sell("Stan pro dva, 1,9 kg", "Dvakrát pod ním pršelo a zůstal suchý. Kolíky kompletní.", cash(2400)),
    sell("Med od táty", "Květový a lesní, 900 g. Sklenice berem zpátky.", cash(180)),
    want("Sháním dětskou postýlku", "Stačí jednoduchá, matraci máme. Přijedu si autem.", between(0, 1500)),
    want("Koupím starší ThinkPad", "Hlavně ať drží baterka a jde klávesnice.", between(1500, 4500), { remote: true }),
    offer("Doučování matematiky", "Přijímačky i vysoká škola. První hodina na zkoušku.", hourly(400), { remote: true }),
    offer("Odvoz dodávkou", "Pračka, gauč, menší stěhování. Pomůžu i nosit.", between(500, 2500), { payments: ["cash"] }),
    offer("Stříhání u mě doma", "Po práci a o víkendu. Dětem i dospělým.", cash(300), { photos: ["barber"] }),
    need("Servis přehazovačky", "Hledám někoho, kdo ji seřídí a ukáže mi to.", ask),
    need("Hlídání psa přes víkend", "Hodná fenka, deset kilo. Krmení přivezu.", cash(800)),
  ],
  sk: [
    bitcoin("sell", "Lightning hneď, stačí prísť na stanicu.", 20, 300, 0),
    bitcoin("buy", "Kúpim aj po menších častiach, hocikedy cez týždeň.", 50, 1000, 1, ["lightning", "onchain"]),
    sell("Detské lyže 90 cm", "Po dvoch deťoch, viazanie nastavené.", cash(25), { photos: ["boots"] }),
    sell("Lampa po babke", "Svieti, len treba novú žiarovku.", cash(20), { photos: ["lamp"] }),
    sell("Jablká zo záhrady", "Nestriekané, dve debničky. Radšej darujem, než nech zhnijú.", free),
    sell("Horský bicykel", "Rám M, nové brzdové platničky. Na fotke je hneď po umytí.", cash(320), { photos: ["bike"] }),
    want("Hľadám knihy pre prváka", "Šlabikár a čokoľvek s veľkými písmenami.", between(0, 15)),
    offer("Strihanie u vás doma", "Dvanásť rokov v salóne a po sebe pozametám. Pánske aj detské.", cash(15), { photos: ["barber"] }),
    offer("Účtovníctvo pre živnostníkov", "Daňové priznanie aj celý rok. Prvá porada zadarmo.", between(40, 200), { remote: true, payments: ["lightning", "other"] }),
    need("Hľadám inštalatéra", "Kvapká batéria v kuchyni a jeden radiátor nehreje.", ask),
  ],
  en: [
    bitcoin("sell", "Weekday evenings near the main station. First time is fine, I will show you how.", 1000, 25000, 2),
    bitcoin("buy", "Moving my savings, a little every week.", 2000, 40000, 0, ["onchain"]),
    sell("Reading lamp", "New cable, warm bulb included.", cash(700), { photos: ["lamp"] }),
    sell("Board games, box of six", "All pieces counted. Leaving the country, so they need a new table.", cash(1200)),
    want("Looking for a small synth", "Volca, Pocket Operator, anything with knobs. Working or almost working.", between(0, 4000), { remote: true }),
    offer("English proofreading", "Native speaker. CVs, theses, websites. Send me a page and I will tell you how long it takes.", between(300, 600), { remote: true, payments: ["lightning", "other"] }),
    offer("Bike repair", "Brakes, gears, new tyres. I come to your place.", hourly(450), { photos: ["bikeWheel"] }),
    need("Somebody to water my plants", "Two weeks in August, eleven pots, one of them is dramatic.", cash(1000)),
  ],
};

/** Of the person who asks and the person who offers, in turns. */
export const TALKS: Readonly<Record<Tongue, readonly (readonly string[])[]>> = {
  cs: [
    ["Ahoj, je to ještě volné?", "Ahoj, je. Kdy by se ti to hodilo?", "Zítra po páté, třeba u nádraží?", "Platí, budu mít modrou bundu."],
    ["Dobrý den, mám zájem. Jde něco udělat s cenou?", "Dobrý den, trochu ano. Kolik jste myslel?", "O deset procent níž a přijedu hned."],
    ["Čau, šlo by to v sobotu dopoledne?", "Šlo, od devíti jsem doma."],
  ],
  sk: [
    ["Ahoj, platí to ešte?", "Ahoj, platí. Odkiaľ si?", "Som kúsok odtiaľ, viem prísť aj dnes.", "Super, o šiestej?"],
    ["Dobrý deň, vedeli by sme sa dohodnúť na víkend?", "Dobrý deň, v nedeľu poobede mám čas."],
  ],
  en: [
    ["Hi, is it still available?", "Hi, yes it is. When would suit you?", "Tomorrow after five?", "Works for me. I will send you the place."],
    ["Hello, I am interested. Could we meet halfway?", "Sure, where are you coming from?"],
  ],
};

/** What somebody who is kept online says to a message. */
export const REPLIES: Readonly<Record<Tongue, readonly string[]>> = {
  cs: ["Jasně, platí.", "Ozvu se večer, teď jsem v práci.", "To zní dobře. Kde se potkáme?"],
  sk: ["Jasné, platí.", "Ozvem sa večer, teraz som v práci.", "To znie dobre. Kde sa stretneme?"],
  en: ["Sure, sounds good.", "I will get back to you tonight, at work now.", "Fine with me. Where should we meet?"],
};

export const NAMES = {
  first: [
    "Adam", "Alžběta", "Barbora", "Daniel", "Dorota", "Eva", "Filip", "Hana", "Ivan", "Jakub", "Jana", "Karolína", "Lenka", "Lucie", "Lukáš", "Magda",
    "Marek", "Matěj", "Nikola", "Oldřich", "Ondřej", "Petra", "Radek", "Silvia", "Šimon", "Tereza", "Tomáš", "Veronika", "Vojtěch", "Zuzana", "Žofie",
  ],
  last: [
    "Balog", "Beneš", "Blaha", "Čech", "Dudek", "Fiala", "Horák", "Hruška", "Hudák", "Jaroš", "Klíma", "Kubiš", "Malík", "Moravec", "Němec", "Oravec", "Říha",
    "Šebesta", "Šimek", "Urban", "Vlk", "Zeman",
  ],
  english: ["Sam Whitfield", "Grace Miller", "Owen Clarke", "Hannah Reed", "Luke Barnes", "Emily Stone", "Jack Turner", "Nora Walsh"],
  /** Saved by many, and never on Vextr. */
  outsiders: ["Máma", "Doktor", "Domovník", "Kadeřnice", "Instalatér", "Práce recepce", "Školka", "Autoservis", "Babička", "Trenér", "Účetní", "Soused", "Pošta", "Kurýr"],
} as const;

export const TONGUES = {
  cs: { country: "CZ", currency: "CZK", towns: ["Praha", "Brno", "Olomouc", "Plzeň", "Ostrava", "Liberec"] },
  sk: { country: "SK", currency: "EUR", towns: ["Bratislava", "Žilina", "Košice", "Nitra"] },
  en: { country: "CZ", currency: "CZK", towns: ["Praha", "Brno"] },
} as const;
