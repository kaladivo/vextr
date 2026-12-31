import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { useI18n } from "@/i18n";
import { type Id, type OfferDetail, useOffer } from "@/model";
import { offerWords } from "@/screens/shared/ModelOfferCard";
import { Button } from "@/ui/Button";
import { ErrorLine, Note } from "@/ui/Notes";
import { SheetScreen, useCloseSheet } from "@/ui/sheet";
import { RequestField } from "./offer/RequestField";
import { useRequest } from "./offer/request";
import { useHasAside } from "./offer/useHasAside";

/** A sheet over the offer. With an aside the text box is on the page of the offer itself. */
export function RequestScreen({ id }: { readonly id: Id }) {
  const page = useOffer(id);
  if (page.state === "gone") return <Redirect href={{ pathname: "/offer/[id]", params: { id } }} />;
  return page.state === "ready" ? <RequestSheet offer={page.offer} /> : null;
}

function RequestSheet({ offer }: { readonly offer: OfferDetail }) {
  const i18n = useI18n();
  const { t } = i18n;
  const hasAside = useHasAside();
  // As it was at first, because the request that is sent here starts a chat, too.
  const [footer] = useState(offer.footer);
  const request = useRequest(offer.id);
  const { title, price } = offerWords(i18n, offer);
  if (footer.state === "talking") return <Redirect href={{ pathname: "/chat/[id]", params: { id: footer.chatId } }} />;
  if (hasAside) return <Redirect href={{ pathname: "/offer/[id]", params: { id: offer.id, write: "1" } }} />;
  return (
    <SheetScreen
      fallback={{ pathname: "/offer/[id]", params: { id: offer.id } }}
      title={t("offerDetail.footer.writeRequest")}
      intro={[title, price].filter(Boolean).join(" · ")}
      footer={<SendButton request={request} />}
    >
      <Fields request={request} />
    </SheetScreen>
  );
}

type Request = { readonly request: ReturnType<typeof useRequest> };

/** Closes the sheet first, so that Back in the chat leads to the offer. */
const useSend = ({ request }: Request) => {
  const close = useCloseSheet();
  const router = useRouter();
  return () => request.send((chatId) => close(() => router.push({ pathname: "/chat/[id]", params: { id: chatId } })));
};

function Fields({ request }: Request) {
  const send = useSend({ request });
  return (
    <>
      <RequestField value={request.text} onChange={request.change} onSend={send} invalid={request.problem !== null} />
      {request.problem && <ErrorLine>{request.problem}</ErrorLine>}
    </>
  );
}

function SendButton({ request }: Request) {
  const { t } = useI18n();
  return (
    <>
      <Button label={t("offerDetail.footer.sendRequest")} onPress={useSend({ request })} />
      <Note>{t("offerDetail.footer.whatTheySee")}</Note>
    </>
  );
}
