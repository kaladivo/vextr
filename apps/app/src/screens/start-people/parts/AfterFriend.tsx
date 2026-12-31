import { useRouter } from "expo-router";
import { useI18n } from "@/i18n";
import { useMyOffers } from "@/model";
import { Button } from "@/ui/Button";

/** The buttons after somebody became a friend: the market is not empty any more, and an offer of mine fills it. */
export function AfterFriend({ onAnother }: { readonly onAnother?: (() => void) | undefined }) {
  const { t } = useI18n();
  const router = useRouter();
  const { active, paused, ended } = useMyOffers();
  const hasOffers = active.length + paused.length + ended.length > 0;
  return (
    <>
      <Button label={t("bringPeople.result.openMarket")} onPress={() => router.dismissTo("/market")} />
      {!hasOffers && (
        <Button
          kind="quiet"
          label={t("market.setupCard.firstOffer.title")}
          onPress={() => router.replace("/new-offer")}
        />
      )}
      {onAnother && <Button kind="text" label={t("bringPeople.qr.addAnother")} onPress={onAnother} />}
    </>
  );
}
