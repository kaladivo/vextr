import type { I18n } from "@/i18n";
import {
  offerConnectionWords,
  paymentWords,
  placeWords,
  priceWords,
  requestConnectionWords,
  sideWord,
} from "@/i18n/words";
import type { Chat, ChatNote, ChatOffer, Connection, Preview, RevealField, Seconds } from "@/model";
import type { ChatRowState } from "@/ui/PersonRows";

type Side = Pick<Chat, "person" | "connections" | "offer">;

export const connectionWords = (i18n: I18n, { mine }: ChatOffer, connection: Connection) =>
  mine ? requestConnectionWords(i18n, connection) : offerConnectionWords(i18n, connection);

/** Their name after they showed it, how we are connected until then. */
export const chatName = (i18n: I18n, { person, connections, offer }: Side) => {
  const [closest] = connections;
  return (
    person.known?.name ?? (closest ? connectionWords(i18n, offer, closest) : undefined) ?? i18n.t("chats.hiddenName")
  );
};

/** "Sells bitcoin", or the title of a thing or a service. */
const offerName = (i18n: I18n, offer: ChatOffer) =>
  offer.type === "bitcoin"
    ? `${sideWord(i18n, offer)} ${i18n.t("common.offerType.bitcoin").toLowerCase()}`
    : offer.title;

const joined = (...parts: readonly string[]) => parts.filter(Boolean).join(" · ");

/** The second line of a chat. */
export const offerLine = (i18n: I18n, offer: ChatOffer) =>
  offer.mine
    ? joined(i18n.t("chats.request.aboutOffer"), offer.title || priceWords(i18n, offer.price))
    : joined(offerName(i18n, offer), placeWords(i18n, offer));

export const placeLine = (i18n: I18n, offer: ChatOffer) =>
  joined(placeWords(i18n, offer), paymentWords(i18n, offer.payments));

export const previewWords = ({ t }: I18n, preview: Preview) => {
  switch (preview.type) {
    case "text":
      return preview.text;
    case "photo":
      return t("chats.reveal.fields.photo");
    case "deleted":
      return t("chats.chat.deletedPlaceholder");
  }
};

export const tradeWords = ({ t }: I18n, state: "theyProposed" | "youProposed" | "agreed" | "done") =>
  `${t("chats.trade.rowLabel")}: ${t(`chats.trade.states.${state}`).toLowerCase()}`;

/** The most important thing about a chat, under its last message. */
export const noteWords = (i18n: I18n, note: ChatNote, offer: ChatOffer): ChatRowState => {
  const { t } = i18n;
  switch (note) {
    case "new request":
      return { mark: "todo", tone: "todo", text: t("chats.request.aboutOffer") };
    case "waiting for answer":
      return { mark: "time", tone: "quiet", text: t("chats.request.sentTitle") };
    case "accepted":
      return { mark: "check", tone: "ok", text: t("chats.requestAccepted"), detail: offer.title || undefined };
    case "declined":
      return { mark: "close", tone: "quiet", text: t("chats.request.declinedTitle") };
    case "cancelled":
      return { mark: "close", tone: "quiet", text: t("chats.request.cancelledTitle") };
    case "left":
      return { mark: "close", tone: "quiet", text: t("chats.closed.title") };
    case "blocked":
      return { mark: "close", tone: "quiet", text: t("chats.closed.blocked") };
    case "offer ended":
      return { mark: "time", tone: "quiet", text: t("chats.request.endedTitle") };
    case "answer trade":
      return { mark: "todo", tone: "todo", text: tradeWords(i18n, "theyProposed") };
    case "trade sent":
      return { mark: "time", tone: "quiet", text: tradeWords(i18n, "youProposed") };
    case "agreed":
    case "done":
      return { mark: "check", tone: "ok", text: tradeWords(i18n, note) };
    case "answer reveal":
      return { mark: "todo", tone: "todo", text: t("chats.reveal.incoming.title") };
    case "revealed":
      return { mark: "open", tone: "quiet", text: t("chats.reveal.revealed.title") };
  }
};

/** "name, photo and phone" */
export const fieldWords = ({ t, format }: I18n, fields: readonly RevealField[]) =>
  format.list(fields.map((field) => t(`chats.reveal.inline.${field}`)));

const isToday = (at: Seconds) => new Date(at * 1000).toDateString() === new Date().toDateString();

/** "Today", "28 Dec" */
export const dayWords = ({ t, format }: I18n, at: Seconds) => (isToday(at) ? t("common.age.today") : format.when(at));

export const shortNpub = (npub: string) => `${npub.slice(0, 9)}…${npub.slice(-4)}`;
