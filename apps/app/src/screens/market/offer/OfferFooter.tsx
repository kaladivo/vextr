import { useRouter } from "expo-router";
import { useI18n } from "@/i18n";
import { hiddenWords } from "@/i18n/words";
import { model, type OfferDetail } from "@/model";
import { useDetailBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { Note } from "@/ui/Notes";

const DAY = 24 * 60 * 60;
const daysUntil = (at: number) => Math.max(1, Math.ceil((at - Date.now() / 1000) / DAY));

/** What can be done with this offer now, with one line that explains it. */
export function OfferFooter({ offer, onWrite }: { readonly offer: OfferDetail; readonly onWrite: () => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  const router = useRouter();
  const back = useDetailBack("/market");
  const { footer, id } = offer;
  switch (footer.state) {
    case "can request":
      return (
        <>
          <Button label={t("offerDetail.footer.writeRequest")} onPress={onWrite} />
          <Note>{t("offerDetail.footer.whatTheySee")}</Note>
        </>
      );
    case "talking":
      return (
        <>
          <Button
            label={t("offerDetail.footer.openChat")}
            onPress={() => router.push({ pathname: "/chat/[id]", params: { id: footer.chatId } })}
          />
          <Note>{t("offerDetail.footer.alreadyTalkingNote")}</Note>
        </>
      );
    case "hidden":
      return (
        <>
          <Button kind="quiet" label={t("market.hidden.showAgain")} onPress={() => model.market.hide(id, false)} />
          <Note>{typeof footer.by === "string" ? t("offerDetail.footer.hiddenByYouNote") : hiddenWords(i18n, footer.by)}</Note>
        </>
      );
    case "cooling down": {
      const count = daysUntil(footer.until);
      return (
        <>
          <Button disabled label={t("offerDetail.footer.coolingDownButton", { count })} onPress={() => {}} />
          <Note>{t("offerDetail.footer.coolingDownNote", { count })}</Note>
        </>
      );
    }
    case "mine":
      return (
        <>
          <Button
            kind="quiet"
            label={t("offerDetail.footer.manageOffer")}
            onPress={() => router.push({ pathname: "/my-offer/[id]", params: { id } })}
          />
          <Note>{t("offerDetail.footer.yoursNote")}</Note>
        </>
      );
    case "ended":
    case "paused":
      return back && <Button kind="quiet" label={t("common.actions.back")} onPress={back} />;
  }
}
