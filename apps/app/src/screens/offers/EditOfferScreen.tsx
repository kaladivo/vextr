import { useRouter } from "expo-router";
import { useState } from "react";
import { useI18n } from "@/i18n";
import { DRAFT_STEPS, model, type OfferDraft, useDraft } from "@/model";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Intro } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";
import { OfferForm } from "./form/OfferForm";
import { type Step, stepOf } from "./form/step";

const readStep = (step: string | undefined): Step => {
  const known = DRAFT_STEPS.find((name) => name === step);
  return known ? stepOf(known) : "price";
};

export function EditOfferScreen({
  id,
  step,
  resume,
}: {
  readonly id: string;
  readonly step?: string;
  /** With any value, saving also puts the paused offer back on the market. */
  readonly resume?: string;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const goBack = useGoBack({ pathname: "/my-offer/[id]", params: { id } });
  const page = useDraft(id);
  const [first] = useState<OfferDraft | null>(page?.draft ?? null);
  const [isAsking, setIsAsking] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const finish = () => {
    if (resume) model.offers.resume(id);
    goBack();
  };
  const discard = () => {
    setIsLeaving(true);
    goBack();
    model.drafts.discard(id);
  };
  if (!page)
    return (
      <Screen header={<BackHeader title={t("newOffer.editTitle")} icon="close" onBack={goBack} />}>
        {!isLeaving && (
          <>
            <Intro title={t("newOffer.myOffer.gone")} />
            <Button label={t("market.segments.myOffers")} onPress={() => router.navigate("/my-offers")} />
          </>
        )}
      </Screen>
    );
  const isChanged = page.restored || JSON.stringify(page.draft) !== JSON.stringify(first);
  return (
    <>
      <OfferForm
        id={id}
        page={page}
        start={readStep(step)}
        title={t("newOffer.editTitle")}
        finishLabel={t(resume ? "newOffer.myOffer.resume" : "newOffer.publish.saveChanges")}
        onClose={() => (isChanged ? setIsAsking(true) : discard())}
        onDiscard={discard}
        onPublished={finish}
      />
      <ConfirmSheet
        title={t("newOffer.leaveConfirm.title")}
        body={t("newOffer.leaveConfirm.body")}
        instead={{ label: t("newOffer.leaveConfirm.keep"), onPress: goBack }}
        confirm={t("newOffer.leaveConfirm.discard")}
        danger
        onConfirm={discard}
        open={isAsking}
        onClose={() => setIsAsking(false)}
      />
    </>
  );
}
