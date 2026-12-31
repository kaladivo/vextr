import type { I18n } from "@/i18n";
import {
  offerConnectionWords,
  offerPaymentWords,
  placeWords,
  priceWords,
  reachWords,
  requestConnectionWords,
  sideWord,
} from "@/i18n/words";
import { termWords } from "@/i18n/tradeWords";
import { type Chat, type ChatEvent, type ChatNote, type ChatOffer, type Connection, model, type Preview, type RevealField, type Seconds } from "@/model";
import type { ChatRowState } from "@/ui/PersonRows";

type Side = Pick<Chat, "person" | "connections" | "offer">;

export const connectionWords = (i18n: I18n, { mine }: ChatOffer, connection: Connection) =>
  mine ? requestConnectionWords(i18n, connection) : offerConnectionWords(i18n, connection);

/** Their name after they showed it, how we are connected until then. */
export const chatName = (i18n: I18n, { person, connections, offer }: Side) => {
  const [closest] = connections;
  if (person.known?.name) return person.known.name;
  if (!closest) return i18n.t("chats.hiddenName");
  return offer.mine ? requestConnectionWords(i18n, closest) : reachWords(i18n, connections).connection;
};

/** "Sells bitcoin", or the title of a thing or a service. */
const offerName = (i18n: I18n, offer: ChatOffer) =>
  offer.type === "bitcoin"
    ? `${sideWord(i18n, offer)} ${i18n.t("common.offerType.bitcoin").toLowerCase()}`
    : offer.title;

const joined = (...parts: readonly string[]) => parts.filter(Boolean).join(" · ");

/** An offer of bitcoin has no title. */
const myOfferName = (i18n: I18n, { title, price }: ChatOffer) => title || priceWords(i18n, price);

/** The second line of a chat. */
export const offerLine = (i18n: I18n, offer: ChatOffer) =>
  offer.mine
    ? joined(i18n.t("chats.request.aboutOffer"), myOfferName(i18n, offer))
    : joined(offerName(i18n, offer), placeWords(i18n, offer));

export const placeLine = (i18n: I18n, offer: ChatOffer) =>
  joined(placeWords(i18n, offer), offerPaymentWords(i18n, offer));

/** The link of an invite is a long row of random characters, so a message shows its title and the `rest` of the text. */
export const inviteIn = ({ t }: I18n, text: string) => {
  for (const word of text.split(/\s+/)) {
    const invite = model.invites.read(word);
    if (invite.type === "unknown") continue;
    const title =
      invite.type === "friend"
        ? t("chats.chat.friendInvite", { name: invite.name })
        : t("chats.chat.clubInvite", { club: invite.name });
    return { invite, title, rest: text.replace(word, "").trim() };
  }
  return null;
};

export const previewWords = (i18n: I18n, preview: Preview) => {
  const { t } = i18n;
  switch (preview.type) {
    case "text": {
      const found = inviteIn(i18n, preview.text);
      return found ? [found.rest, found.title].filter(Boolean).join(" ") : preview.text;
    }
    case "photo":
      return t("chats.reveal.fields.photo");
    case "deleted":
      return t("chats.chat.deletedPlaceholder");
    case "revealed":
      return t("chats.reveal.revealed.preview");
  }
};

export const eventWords = (i18n: I18n, event: ChatEvent, isMine: boolean) => {
  const { t } = i18n;
  switch (event.event) {
    case "accepted":
      return t("chats.requestAccepted");
    case "revealed":
      return t("chats.reveal.revealed.title");
    case "agreed":
      return `${t("chats.trade.states.agreed")}: ${termWords(i18n, event.terms)}`;
    case "proposed":
      return t(isMine ? "chats.trade.youSuggested" : "chats.trade.theySuggested", { terms: termWords(i18n, event.terms) });
  }
};

export const tradeWords = ({ t }: I18n, state: "theyProposed" | "youProposed" | "agreed" | "done") =>
  `${t("chats.trade.rowLabel")}: ${t(`chats.trade.states.${state}`).toLowerCase()}`;

/** The most important thing about a chat, under its last message. */
export const noteWords = (i18n: I18n, note: ChatNote, offer: ChatOffer): ChatRowState => {
  const { t } = i18n;
  const detail = offer.mine ? myOfferName(i18n, offer) : offerName(i18n, offer);
  switch (note) {
    case "new request":
      return { mark: "todo", tone: "todo", text: t("chats.request.aboutOffer"), detail };
    case "waiting for answer":
      return { mark: "time", tone: "quiet", text: t("chats.request.sentTitle"), detail };
    case "accepted":
      return { mark: "check", tone: "ok", text: t("chats.requestAccepted"), detail };
    case "declined":
      return { mark: "close", tone: "quiet", text: t("chats.request.declinedTitle"), detail };
    case "cancelled":
      return { mark: "close", tone: "quiet", text: t("chats.request.cancelledTitle"), detail };
    case "left":
      return { mark: "close", tone: "quiet", text: t("chats.closed.title"), detail };
    case "blocked":
      return { mark: "close", tone: "quiet", text: t("chats.closed.blocked"), detail };
    case "offer ended":
      return { mark: "time", tone: "quiet", text: t("chats.request.endedTitle"), detail };
    case "answer trade":
      return { mark: "todo", tone: "todo", text: tradeWords(i18n, "theyProposed"), detail };
    case "trade sent":
      return { mark: "time", tone: "quiet", text: tradeWords(i18n, "youProposed"), detail };
    case "agreed":
    case "done":
      return { mark: "check", tone: "ok", text: tradeWords(i18n, note), detail };
    case "answer reveal":
      return { mark: "todo", tone: "todo", text: t("chats.reveal.incoming.title"), detail };
    case "revealed":
      return { mark: "open", tone: "quiet", text: t("chats.reveal.revealed.title"), detail };
  }
};

/** "name, photo and phone" */
export const fieldWords = ({ t, format }: I18n, fields: readonly RevealField[]) =>
  format.list(fields.map((field) => t(`chats.reveal.inline.${field}`)));

const isToday = (at: Seconds) => new Date(at * 1000).toDateString() === new Date().toDateString();

/** "Today", "28 Dec" */
export const dayWords = ({ t, format }: I18n, at: Seconds) => (isToday(at) ? t("common.age.today") : format.when(at));

export const shortNpub = (npub: string) => `${npub.slice(0, 9)}…${npub.slice(-4)}`;
