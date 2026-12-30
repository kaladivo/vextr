import { useRouter } from "expo-router";
import { useState } from "react";
import { useI18n } from "@/i18n";
import { model, useDraft } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { useRoom } from "@/ui/theme";
import { OfferForm } from "./form/OfferForm";

/** The draft is saved with every change, so leaving needs no question. */
export function NewOfferScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const close = useGoBack("/market");
  const { isWide } = useRoom();
  const page = useDraft("new");
  const [round, setRound] = useState(0);
  if (!page) return null;
  return (
    <OfferForm
      key={round}
      id="new"
      page={page}
      title={t("newOffer.title")}
      finishLabel={t("newOffer.publish.publishButton")}
      onClose={close}
      onDiscard={() => {
        model.drafts.discard("new");
        setRound(round + 1);
      }}
      onPublished={(id) => {
        if (isWide) router.replace({ pathname: "/my-offer/[id]", params: { id } });
        else router.dismissTo("/my-offers");
      }}
    />
  );
}
