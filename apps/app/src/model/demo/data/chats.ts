import type { ChatOffer, MessageContent, MessageRow, Preview } from "../../chats";
import type { Reveal, RevealedPerson } from "../../reveal";
import type { Connection, Id, OfferSummary, Seconds } from "../../shared";
import { changedTerms, NO_TERMS, type Trade, type TradeTerms } from "../../trade";
import type { StoredChat, StoredMyOffer, StoredOffer } from "../state";
import { avatar, DAY, HOUR, MINUTE, newId, next, now, photo } from "./make";
import { through } from "./people";

export const NOTHING_SHOWN: Reveal = { question: { state: "none" }, sent: [], theirs: null, friendship: "not yet" };

export function chatOffer(offer: OfferSummary & { readonly id: Id; readonly mine: boolean }): ChatOffer {
  const { id, mine, type, side, title, text, price, areas, remote, payments, languages, status } = offer;
  return { id, mine, type, side, title, text, price, areas, remote, payments, languages, status };
}

export function previewOf({ content, mine }: MessageRow): Preview {
  if (content.type === "photo" || content.type === "deleted") return { type: content.type, mine };
  if (content.type === "event") return content.event === "revealed" ? { type: "revealed", mine } : { type: "text", text: "", mine };
  return { type: "text", text: content.text, mine };
}

const dayOf = (at: Seconds) => new Date(at * 1000).toDateString();

export function newMessage(
  before: readonly MessageRow[],
  message: Pick<MessageRow, "mine" | "content"> & Partial<MessageRow>,
): MessageRow {
  const last = before.at(-1);
  const at = message.at ?? now();
  return {
    id: newId("message"),
    at,
    startsDay: !last || dayOf(last.at) !== dayOf(at),
    replyTo: null,
    reactions: [],
    delivery: message.mine && message.content.type !== "event" ? "sent" : null,
    ...message,
  };
}

type Line = Partial<MessageRow> & { readonly from: "me" | "them"; readonly ago: number; readonly says: string | MessageContent };

const request = (from: Line["from"], ago: number, text: string): Line => ({ from, ago, says: { type: "request", text } });
const event = (ago: number, name: "accepted" | "revealed"): Line => ({ from: "me", ago, says: { type: "event", event: name } });
const proposed = (from: Line["from"], ago: number, terms: Partial<TradeTerms>): Line => ({
  from,
  ago,
  says: { type: "event", event: "proposed", terms: { ...NO_TERMS, ...terms } },
});
const agreed = (ago: number, terms: Partial<TradeTerms>, isCurrent = true): Line => ({
  from: "me",
  ago,
  says: { type: "event", event: "agreed", terms: { ...NO_TERMS, ...terms }, isCurrent },
});

function conversation(lines: readonly Line[]): readonly MessageRow[] {
  const rows: MessageRow[] = [];
  for (const { from, ago, says, ...rest } of lines) {
    const content = typeof says === "string" ? ({ type: "text", text: says } as const) : says;
    rows.push(newMessage(rows, { mine: from === "me", at: now() - ago, content, ...rest }));
  }
  return rows;
}

function trade(state: "proposed" | "changed" | "agreed" | "done", by: "me" | "them", terms: Partial<TradeTerms>, before?: Partial<TradeTerms>): Trade {
  const full = { ...NO_TERMS, ...terms };
  const previous = before ? { ...NO_TERMS, ...before } : null;
  return { state, by, id: newId("trade"), terms: full, previous, changed: changedTerms(previous, full) };
}

const shown = (person: Partial<RevealedPerson>): RevealedPerson => ({
  name: null,
  photo: null,
  phone: null,
  npub: null,
  ...person,
});

type Written = Partial<StoredChat> & { readonly offerId: Id; readonly connections: readonly Connection[]; readonly lines: readonly Line[] };

export function chats(
  others: readonly StoredOffer[],
  mine: readonly StoredMyOffer[],
): readonly StoredChat[] {
  const all = new Map<Id, StoredOffer | StoredMyOffer>([...others, ...mine].map((offer) => [offer.id, offer]));

  const chat = (id: Id, { offerId, lines, ...rest }: Written): StoredChat => {
    const offer = all.get(offerId);
    if (!offer) throw new Error(`No sample offer is called ${offerId}`);
    return {
      id,
      person: { avatar: offer.mine ? avatar(id) : offer.avatar, known: null },
      offer: chatOffer(offer),
      phase: { type: "open" },
      trade: { state: "none" },
      reveal: NOTHING_SHOWN,
      messages: conversation(lines),
      unread: 0,
      ...rest,
    };
  };

  const saturday = next(6, 15);
  const thursday = next(4, 18, 30);
  const bitcoinTerms: Partial<TradeTerms> = {
    price: { amount: "20000", currency: "CZK" },
    sats: 1_075_035,
    rate: { amount: "1860420", currency: "CZK" },
    place: "Kavárna u Lužánek, Brno",
    time: thursday,
    payments: ["cash", "lightning"],
  };
  const sentTerms = { ...bitcoinTerms, place: "Brno, Zelný trh" };
  const chairsTerms: Partial<TradeTerms> = {
    price: { amount: "1100", currency: "CZK" },
    place: "Brno-Lužánky",
    time: saturday,
    payments: ["cash"],
  };
  const laterChairsTerms = { ...chairsTerms, time: saturday + 2 * HOUR };
  const bootsTerms: Partial<TradeTerms> = {
    price: { amount: "600", currency: "CZK" },
    place: "Brno, hlavní nádraží pod hodinami",
    time: saturday,
    payments: ["cash"],
  };
  const lampTerms: Partial<TradeTerms> = { price: { amount: "400", currency: "CZK" }, place: "Brno, Moravské náměstí", payments: ["cash"] };

  return [
    chat("request-contact", {
      offerId: "my-bitcoin",
      connections: [through.contact("eva"), through.bitcoiners],
      phase: { type: "asked me" },
      lines: [request("them", 4 * MINUTE, "Dobrý den, vzal bych 20 000 Kč. Hodí se vám čtvrtek po šesté u nádraží?")],
      unread: 1,
    }),
    chat("trade-proposed", {
      offerId: "eva-bitcoin",
      connections: [through.friendOf("marek"), through.contact("eva"), through.bitcoiners],
      trade: trade("proposed", "them", bitcoinTerms),
      lines: [
        request("me", 5 * HOUR, "Ahoj, chtěla bych za 20 000 Kč. Jsem v Brně celý týden."),
        event(4 * HOUR, "accepted"),
        proposed("them", 3 * HOUR + 60, bitcoinTerms),
        { from: "them", ago: 3 * HOUR, says: "Čtvrtek v půl sedmé? Navrhl jsem to nahoře, mrkněte." },
      ],
      unread: 1,
    }),
    chat("open", {
      offerId: "lamp",
      connections: [through.friendOf("marek")],
      lines: [
        request("me", 2 * DAY + 3 * HOUR, "Dobrý den, je ta lampa ještě volná? Vyzvedla bych ji na Žižkově."),
        event(2 * DAY + 2 * HOUR, "accepted"),
        { from: "them", ago: 2 * DAY + 2 * HOUR - 60, says: "Je. Kabel je nový, stínidlo má vzadu malý škrábanec, pošlu fotku." },
        { from: "them", ago: 2 * DAY + 2 * HOUR - 120, says: { type: "photo", photo: photo("lamp") }, reactions: [{ emoji: "👍", mine: true }] },
        { id: "scratch", from: "me", ago: 2 * DAY + HOUR, says: "Ten vůbec nevadí." },
        { from: "me", ago: DAY + 5 * HOUR, says: { type: "deleted" } },
        { from: "me", ago: DAY + 5 * HOUR - 30, says: "Můžu v sobotu odpoledne?", reactions: [{ emoji: "🙏", mine: false }] },
        {
          from: "them",
          ago: DAY + 4 * HOUR,
          says: "To jsem rád. Žárovku přidám.",
          replyTo: { id: "scratch", preview: { type: "text", text: "Ten vůbec nevadí.", mine: true } },
        },
        { from: "them", ago: 3 * HOUR, says: "Sobota se hodí, jsem doma od dvou." },
        { from: "me", ago: 2 * HOUR, says: "Přijdu ve tři.", delivery: "failed" },
        { from: "me", ago: 12, says: "A vezmu si krabici.", delivery: "waiting" },
      ],
    }),
    chat("request-friend", {
      offerId: "my-chairs",
      connections: [through.friend],
      phase: { type: "asked me" },
      lines: [request("them", 50 * MINUTE, "Ahoj! Sú tie lyže aj pre niekoho, kto má 182 cm?")],
      unread: 1,
    }),
    chat("request-unproven", {
      offerId: "my-bitcoin",
      connections: [through.unproven],
      phase: { type: "asked me" },
      lines: [request("them", 6 * HOUR, "Hi, I can pay cash today. All of it.")],
      unread: 1,
    }),
    chat("request-sent", {
      offerId: "haircut",
      connections: [through.myNumber],
      phase: { type: "asked them", delivery: "sent" },
      lines: [request("me", 7 * HOUR, "Dobrý deň, potrebovali by sme ostrihať dvoch chlapcov, päť a osem rokov. Dá sa cez víkend?")],
    }),
    chat("request-waiting", {
      offerId: "translation",
      connections: [through.friendOf("tomas")],
      phase: { type: "asked them", delivery: "waiting" },
      lines: [{ ...request("me", 8 * MINUTE, "Hi! I have a two page CV in English. Could you look at it this week?"), delivery: "waiting" }],
    }),
    chat("reveal-asked", {
      offerId: "my-bitcoin",
      connections: [through.bitcoiners],
      reveal: { ...NOTHING_SHOWN, question: { state: "they asked", id: "question-1", fields: ["name", "photo", "phone"] } },
      lines: [
        request("them", DAY + 2 * HOUR, "Zdravím, sháním 5 000 Kč na zkoušku."),
        event(DAY + HOUR, "accepted"),
        { from: "them", ago: 9 * HOUR, says: "Ať se u nádraží poznáme, ukážeme se?" },
      ],
      unread: 1,
    }),
    chat("trade-changed", {
      offerId: "my-chairs",
      connections: [through.contact("jana")],
      trade: trade("changed", "them", laterChairsTerms, chairsTerms),
      lines: [
        request("them", 2 * DAY, "Dobrý den, za 1 100 bych je vzala."),
        event(DAY + 9 * HOUR, "accepted"),
        proposed("me", DAY + 8 * HOUR + 60, chairsTerms),
        agreed(DAY + 8 * HOUR, chairsTerms, false),
        { from: "them", ago: 10 * HOUR, says: "Nestíhám ve tři, šlo by to v pět?" },
        proposed("them", 10 * HOUR - 60, laterChairsTerms),
      ],
      unread: 2,
    }),
    chat("agreed", {
      offerId: "boots",
      connections: [through.contact("jana")],
      trade: trade("agreed", "me", bootsTerms),
      lines: [
        request("me", 3 * DAY, "Dobrý den, 28,5 je přesně naše. Můžu si je zkusit?"),
        event(3 * DAY - HOUR, "accepted"),
        { from: "them", ago: 2 * DAY + 8 * HOUR, says: "Jasně, přinesu je v sobotu." },
        proposed("me", 2 * DAY + 7 * HOUR + 60, bootsTerms),
        agreed(2 * DAY + 7 * HOUR, bootsTerms),
        { from: "me", ago: 11 * HOUR, says: "Budu mít červenou čepici." },
      ],
    }),
    chat("trade-sent", {
      offerId: "my-bitcoin",
      connections: [through.friendOf("tomas")],
      trade: trade("proposed", "me", sentTerms),
      lines: [
        request("them", DAY + 7 * HOUR, "Hi, is Thursday evening OK? I would take 20k."),
        event(DAY + 6 * HOUR, "accepted"),
        proposed("me", 13 * HOUR + 60, sentTerms),
        { from: "me", ago: 13 * HOUR, says: "Thursday works. I sent you the details." },
      ],
    }),
    chat("revealed", {
      offerId: "bike",
      connections: [through.friendOf("tomas"), through.contact("eva")],
      person: { avatar: avatar("bike"), known: { name: "Ondřej", photo: photo("ondrej") } },
      reveal: {
        question: { state: "none" },
        sent: ["name", "photo", "phone"],
        theirs: shown({ name: "Ondřej", photo: photo("ondrej"), phone: { number: "+420 777 000 091", verified: true } }),
        friendship: "possible",
      },
      lines: [
        request("me", 4 * DAY, "Ahoj, jsem ze Znojma, ale v pátek jedu přes Olomouc. Je kolo ještě k mání?"),
        event(4 * DAY - HOUR, "accepted"),
        { from: "them", ago: 3 * DAY, says: "Je, a stojí umyté v garáži." },
        event(DAY + 3 * HOUR, "revealed"),
        { from: "them", ago: DAY + 2 * HOUR, says: "Těší mě, Terezo. Zavolejte, až budete na výpadovce." },
      ],
    }),
    chat("reveal-sent", {
      offerId: "synth",
      connections: [through.friendOf("sam")],
      reveal: { ...NOTHING_SHOWN, question: { state: "you asked", fields: ["name", "npub"] } },
      lines: [
        request("me", 4 * DAY, "I have a Volca Keys in a drawer. One key sticks a bit."),
        event(4 * DAY - HOUR, "accepted"),
        { from: "them", ago: 2 * DAY, says: "A sticky key is fine, I can fix that." },
      ],
    }),
    chat("reveal-declined", {
      offerId: "math",
      connections: [through.friendOf("tomas"), through.cyclists],
      reveal: { ...NOTHING_SHOWN, question: { state: "they declined" } },
      lines: [
        request("me", 5 * DAY, "Dobrý den, syn dělá v dubnu přijímačky. Máte místo?"),
        event(5 * DAY - HOUR, "accepted"),
        { from: "them", ago: 3 * DAY, says: "Mám čtvrtky od čtyř. Jméno si nechám až na první hodinu." },
      ],
    }),
    chat("reveal-waiting", {
      offerId: "plumber-wanted",
      connections: [through.friend],
      reveal: { ...NOTHING_SHOWN, question: { state: "waiting for theirs", fields: ["name", "phone"] }, sent: ["name", "phone"] },
      lines: [
        request("me", 6 * DAY, "Radiátor viem odvzdušniť aj batériu vymeniť. Kedy?"),
        event(6 * DAY - HOUR, "accepted"),
        { from: "me", ago: 4 * DAY, says: "Poslala som vám číslo." },
      ],
    }),
    chat("revealed-by-name", {
      offerId: "my-lamp",
      connections: [through.cyclists],
      person: { avatar: avatar("revealed-by-name"), known: { name: "Bára", photo: null } },
      trade: trade("done", "them", lampTerms),
      reveal: {
        question: { state: "none" },
        sent: ["name"],
        theirs: shown({ name: "Bára" }),
        friendship: "needs phone or npub",
      },
      lines: [
        request("them", 9 * DAY, "Dobrý den, lampu bych si vzala, žárovku mám."),
        event(9 * DAY - HOUR, "accepted"),
        proposed("them", 8 * DAY + 60, lampTerms),
        agreed(8 * DAY, lampTerms),
        event(8 * DAY - HOUR, "revealed"),
        { from: "them", ago: 6 * DAY, says: "Svítí krásně, děkuju!", reactions: [{ emoji: "❤️", mine: true }] },
      ],
    }),
    chat("declined", {
      offerId: "club-bitcoin",
      connections: [through.bitcoiners],
      phase: { type: "declined", by: "them", reason: "Tenhle týden už mám plno. Zkuste to příští.", askAgainAt: now() + 30 * HOUR },
      lines: [request("me", 7 * DAY, "Ahoj, stačilo by mi 3 000 Kč.")],
    }),
    chat("declined-by-me", {
      offerId: "my-chairs",
      connections: [through.contact("taxi")],
      phase: { type: "declined", by: "me", reason: null, askAgainAt: null },
      lines: [request("them", 8 * DAY, "Dáte je za pětistovku?")],
    }),
    chat("cancelled", {
      offerId: "my-bitcoin",
      connections: [through.contact("jana")],
      phase: { type: "cancelled", by: "them" },
      lines: [request("them", 9 * DAY, "Mal by som záujem o 10 000 Kč.")],
    }),
    chat("left", {
      offerId: "moving-boxes",
      connections: [through.contact("eva"), through.contact("jana")],
      phase: { type: "left", by: "them" },
      lines: [
        request("me", 10 * DAY, "Dobrý den, krabice si odvezu hned dnes."),
        event(10 * DAY - HOUR, "accepted"),
        { from: "them", ago: 9 * DAY, says: "Už si je bohužel vzal soused." },
      ],
    }),
    chat("blocked", {
      offerId: "my-bitcoin",
      connections: [through.unproven],
      phase: { type: "blocked" },
      lines: [
        request("them", 11 * DAY, "Write me your address."),
        event(11 * DAY - HOUR, "accepted"),
        { from: "them", ago: 11 * DAY - 2 * HOUR, says: "Address? I am outside." },
      ],
    }),
    chat("offer-ended", {
      offerId: "ended",
      connections: [through.contact("eva")],
      phase: { type: "offer ended" },
      lines: [request("me", 12 * DAY, "Dobrý den, jak je gauč široký?")],
    }),
  ];
}

const SMALL_TALK = [
  "Dobře, platí.",
  "Jasné, dám vedieť.",
  "Sounds good to me.",
  "Můžu si to nejdřív prohlédnout? Rád bych viděl i spodek a jestli to nevrže.",
  "Prídem vlakom, tak o piatej.",
];

/** For checking that a long chat scrolls well. */
export function longConversation(count: number): readonly MessageRow[] {
  return conversation(
    Array.from({ length: count }, (_, i) => ({
      from: i % 3 === 0 ? "me" : "them",
      ago: (count - i) * 37 * MINUTE,
      says: SMALL_TALK[i % SMALL_TALK.length] as string,
    })),
  );
}
