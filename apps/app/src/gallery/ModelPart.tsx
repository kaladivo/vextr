import { useI18n } from "@/i18n";
import { agreeWords, termLines, tradeState } from "@/i18n/tradeWords";
import { requestConnectionWords } from "@/i18n/words";
import { type ChatRow as Chat, useChat, useChats, useMarket, useRate } from "@/model";
import { ModelOfferCard } from "@/screens/shared/ModelOfferCard";
import { PersonPicture } from "@/screens/shared/PersonPicture";
import { TradeBlock } from "@/ui/chat/Trade";
import { PersonRow } from "@/ui/PersonRows";
import { Example } from "./Example";

const nothing = () => {};

function Trade({ id }: { readonly id: string }) {
  const i18n = useI18n();
  const page = useChat(id);
  const rate = useRate("CZK");
  if (page.state !== "ready") return null;
  const { trade } = page.chat;
  const market = rate.state === "known" ? rate.perBitcoin : null;
  return (
    <TradeBlock
      state={tradeState(trade)}
      lines={termLines(i18n, page.chat, market)}
      agreeLabel={trade.state === "none" ? "" : agreeWords(i18n, trade.terms)}
      onAgree={nothing}
      onOpen={nothing}
      onSuggest={nothing}
      onDone={nothing}
    />
  );
}

function Person({ chat }: { readonly chat: Chat }) {
  const i18n = useI18n();
  const [closest] = chat.connections;
  return (
    <PersonRow
      picture={<PersonPicture person={chat.person} />}
      name={chat.person.known?.name ?? (closest ? requestConnectionWords(i18n, closest) : "")}
      note={i18n.format.when(chat.at)}
      onPress={nothing}
    />
  );
}

/** What the words of the copy make out of the data of the model. */
export function ModelPart() {
  const { rows } = useMarket();
  const { requests, chats } = useChats("");
  return (
    <>
      <Example title="Offers">
        {rows.map((row) => row.type === "offer" && <ModelOfferCard key={row.id} offer={row.offer} onPress={nothing} />)}
      </Example>
      <Example title="Trades">
        {["trade-proposed", "trade-changed", "trade-sent", "agreed"].map((id) => (
          <Trade key={id} id={id} />
        ))}
      </Example>
      <Example title="People in chats">
        {[...requests, ...chats].map((chat) => (
          <Person key={chat.id} chat={chat} />
        ))}
      </Example>
    </>
  );
}
