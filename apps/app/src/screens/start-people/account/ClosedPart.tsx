import { useState } from "react";
import { Linking, Platform, StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type Distributor, isGoogleOrApple, model, type Seconds, type Waking } from "@/model";
import { Button } from "@/ui/Button";
import { Joined } from "@/ui/Joined";
import { ErrorLine, InfoRow, SectionHeading } from "@/ui/Notes";
import { ChoiceCard, SettingsRow } from "@/ui/Row";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";

const isIos = Platform.OS === "ios";
const SUNUP = "https://f-droid.org/packages/org.unifiedpush.distributor.sunup/";
const NTFY = "https://f-droid.org/packages/io.heckel.ntfy/";

function useLastWoken() {
  const { t, format } = useI18n();
  return (at: Seconds | null) => {
    if (at === null) return t("account.notifications.closed.neverWoken");
    const time = format.time(at);
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const day = new Date(at * 1000).toDateString();
    if (day === new Date().toDateString()) return t("account.notifications.closed.lastWokenToday", { time });
    if (day === yesterday.toDateString()) return t("account.notifications.closed.lastWokenYesterday", { time });
    return t("account.notifications.closed.lastWokenDate", { date: format.day(at), time });
  };
}

/** Whether the chosen app really wakes this one. */
function Check({ distributor, lastWake }: { readonly distributor: Distributor; readonly lastWake: Seconds | null }) {
  const { t } = useI18n();
  const lastWoken = useLastWoken();
  const [state, setState] = useState<"idle" | "trying" | "ok" | "failed">("idle");
  const start = async () => {
    setState("trying");
    setState((await model.account.tryWaking()).ok ? "ok" : "failed");
  };
  return (
    <Tile style={styles.check}>
      <View style={styles.row}>
        <Text variant="meta" colour="ink2" style={styles.lastWoken}>
          {state === "trying" ? t("account.notifications.closed.trying") : lastWoken(lastWake)}
        </Text>
        <Button
          small
          kind="raised"
          label={t("account.notifications.closed.tryButton")}
          busy={state === "trying"}
          onPress={() => void start()}
        />
      </View>
      {state === "ok" && <InfoRow icon="check">{t("account.notifications.closed.tryOk")}</InfoRow>}
      {state === "failed" && (
        <ErrorLine>
          {isGoogleOrApple(distributor)
            ? t("account.notifications.closed.tryFailedExpo")
            : t("account.notifications.closed.tryFailed", { name: distributor.name })}
        </ErrorLine>
      )}
    </Tile>
  );
}

/** Who wakes the closed app: the system from time to time, Google or Apple, or an app that keeps a connection for it. */
export function ClosedPart({ waking: { distributors, chosen, lastWake } }: { readonly waking: Waking }) {
  const { t } = useI18n();
  const current = distributors.find(({ id }) => id === chosen);
  const helperOf = (distributor: Distributor) => {
    if (!isGoogleOrApple(distributor)) return t("account.notifications.closed.distributorHelper");
    const helper = t("account.notifications.closed.expoHelper", { name: distributor.name });
    return isIos ? `${t("account.notifications.closed.appleLimits")} ${helper}` : helper;
  };
  return (
    <View style={styles.part}>
      <SectionHeading>{t("account.notifications.closed.heading")}</SectionHeading>
      <View role="radiogroup" aria-label={t("account.notifications.closed.heading")} style={styles.choices}>
        <ChoiceCard
          title={t("account.notifications.closed.selfTitle")}
          note={t(isIos ? "account.notifications.lateNote" : "account.notifications.closed.selfHelper")}
          chosen={!current}
          onChoose={() => model.account.setWaking(null)}
        />
        {distributors.map((distributor) => (
          <ChoiceCard
            key={distributor.id}
            title={t("account.notifications.closed.distributorTitle", { name: distributor.name })}
            note={helperOf(distributor)}
            chosen={distributor.id === chosen}
            onChoose={() => model.account.setWaking(distributor.id)}
          />
        ))}
      </View>
      {current && <Check key={current.id} distributor={current} lastWake={lastWake} />}
      {!isIos && distributors.every(isGoogleOrApple) && (
        <>
          <InfoRow icon="bolt">
            {t(distributors.length === 0 ? "account.notifications.closed.noneInstalled" : "account.notifications.closed.withoutGoogle")}
          </InfoRow>
          <Joined>
            <SettingsRow icon="open" label={t("account.notifications.closed.sunupLink")} onPress={() => void Linking.openURL(SUNUP)} />
            <SettingsRow icon="open" label={t("account.notifications.closed.ntfyLink")} onPress={() => void Linking.openURL(NTFY)} />
          </Joined>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  part: { gap: 10 },
  choices: { gap: 8 },
  check: { paddingVertical: 8, paddingLeft: 14, paddingRight: 8 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 },
  lastWoken: { flexGrow: 1, flexShrink: 1, flexBasis: 160 },
});
