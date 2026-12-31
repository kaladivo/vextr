import { useRouter } from "expo-router";
import { useI18n } from "@/i18n";
import { model, useStatus } from "@/model";
import { OfflineBanner } from "@/ui/Messages";

/** Why nothing I do gets anywhere now: no connection, a wrong clock, or no room. One at a time, the most urgent first. */
export function UrgentNotice() {
  const { t } = useI18n();
  const { offline, queued, storage, wrongClock } = useStatus();
  if (offline)
    return (
      <OfflineBanner
        title={t("everywhere.offlineBanner.title")}
        note={queued > 0 ? t("everywhere.queuedWrites.count", { count: queued }) : t("everywhere.offlineBanner.body")}
        action={{ label: t("common.actions.retry"), onPress: model.app.retryConnection }}
      />
    );
  if (wrongClock) return <OfflineBanner icon="alert" title={t("everywhere.errors.wrongClock")} />;
  if (storage === "full") return <OfflineBanner icon="alert" title={t("everywhere.fullStorage.title")} note={t("everywhere.fullStorage.body")} />;
  return null;
}

/** Under the header of a list. */
export function OfflineNotice() {
  const { t } = useI18n();
  const router = useRouter();
  const { offline, storage, wrongClock } = useStatus();
  if (offline || wrongClock || storage === "full") return <UrgentNotice />;
  if (storage === "temporary")
    return (
      <OfflineBanner
        icon="alert"
        title={t("everywhere.temporaryStorage.title")}
        note={t("everywhere.temporaryStorage.body")}
        action={{ label: t("everywhere.temporaryStorage.action"), onPress: () => router.push("/account/recovery-key") }}
      />
    );
  return null;
}
