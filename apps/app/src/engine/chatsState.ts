import { computed } from "@preact/signals-core";
import { chatState, type ChatMessage, type ChatPair, type ChatState, type KeyPair } from "@vextr/core";
import { groups } from "./reactive";
import type { OffersState } from "./offersState";
import type { State } from "./state";
import type { RowOf } from "./storage/tables";

export type OpenChat = {
  readonly id: string;
  readonly row: RowOf<"chat">;
  readonly pair: ChatPair;
  /** My key in this chat. */
  readonly me: KeyPair;
  /** I wrote the offer. */
  readonly isAuthor: boolean;
  readonly messages: readonly RowOf<"message">[];
  readonly state: ChatState;
};

export function createChatsState({ tables, keys }: State, { mineByPubkey }: OffersState) {
  const messagesOf = groups(() => tables.message.rows().values(), ({ chat }) => chat);
  const opened = new WeakMap<RowOf<"chat">, OpenChat>();

  /** Null while the offer of mine that it is about has not been synced. */
  function open(row: RowOf<"chat">): OpenChat | null {
    const messages = messagesOf.value.get(row.id) ?? [];
    const own = mineByPubkey.value.get(row.offer);
    const known = opened.get(row);
    if (known && known.messages === messages && known.isAuthor === (own !== undefined)) return known;
    const pair: ChatPair = { offer: row.offer, request: row.request };
    const me = own ? keys.offer(own.offer.id) : keys.request(row.offer);
    if (!own && me.pk !== row.request) return null;
    const state = chatState(messages.map(({ message }) => message), pair, me.pk);
    const chat = { id: row.id, row, pair, me, isAuthor: own !== undefined, messages, state };
    opened.set(row, chat);
    return chat;
  }

  /** A chat keeps its object until something in it changes. */
  const chats = computed(() => new Map([...tables.chat.rows().values()].flatMap((row) => open(row) ?? []).map((chat) => [chat.id, chat])));
  const byOffer = computed(() => {
    const started = [...chats.value.values()].filter(({ isAuthor }) => !isAuthor);
    return new Map(started.map((chat) => [chat.pair.offer, chat]));
  });
  return { messagesOf, chats, byOffer };
}
export type ChatsState = ReturnType<typeof createChatsState>;

/** Messages arrive in any order. */
export const newestAt = ({ messages }: Pick<OpenChat, "messages">) => messages.reduce((latest, { message }) => Math.max(latest, message.at), 0);

export const isMine = ({ me }: Pick<OpenChat, "me">, { from }: Pick<ChatMessage, "from">) => from === me.pk;
