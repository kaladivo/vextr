import { useState } from "react";
import { Platform, StyleSheet } from "react-native";
import { useI18n } from "@/i18n";
import { model, NOTICE_TYPES, useNotifications, useWaking } from "@/model";
import { useDetailBack } from "@/shell/navigation";
import { BackHeader } from "@/ui/Header";
import { OfflineBanner } from "@/ui/Messages";
import { InfoRow } from "@/ui/Notes";
import { SwitchRow } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Tile } from "@/ui/Tile";
import { View } from "react-native";
import { BrowserPart } from "./BrowserPart";
import { ClosedPart } from "./ClosedPart";

const isWeb = Platform.OS === "web";
/** A browser shows nothing at a later time by itself. */
const TYPES = NOTICE_TYPES.filter((type) => type !== "ending" || !isWeb);

function DeniedBanner() {
  const { t } = useI18n();
  return (
    <View style={styles.banner}>
      <OfflineBanner
        icon="bell"
        title={t(isWeb ? "account.notifications.browserBlocked" : "account.notifications.deniedBanner")}
        action={isWeb ? undefined : { label: t("common.actions.openSettings"), onPress: model.app.openSystemSettings }}
      />
    </View>
  );
}

export function NotificationsScreen() {
  const { t } = useI18n();
  const goBack = useDetailBack("/account");
  const { access, isOn, types, canBeLate } = useNotifications();
  const waking = useWaking();
  const [isAsking, setIsAsking] = useState(false);
  const isDenied = access === "denied";
  const change = async (on: boolean) => {
    setIsAsking(true);
    await model.account.setNotifications(on);
    setIsAsking(false);
  };
  return (
    <Screen
      header={<BackHeader title={t("account.notifications.title")} onBack={goBack} />}
      contentStyle={styles.content}
    >
      {isDenied && <DeniedBanner />}
      <Tile>
        <SwitchRow
          background="none"
          title={t("account.notifications.masterToggle")}
          on={isOn}
          disabled={isDenied || isAsking}
          onChange={(on) => void change(on)}
        />
      </Tile>
      <Tile>
        {TYPES.map((type) => (
          <SwitchRow
            key={type}
            background="none"
            title={t(`account.notifications.types.${type}`)}
            note={type === "messages" ? undefined : t(`account.notifications.types.${type}Helper`)}
            on={types[type] && isOn}
            disabled={!isOn}
            onChange={(on) => model.account.setNoticeType(type, on)}
          />
        ))}
      </Tile>
      {waking && (isWeb ? <BrowserPart waking={waking} isOn={isOn} /> : <ClosedPart waking={waking} />)}
      {!waking && (isWeb || canBeLate) && (
        <InfoRow icon="time">
          {t(isWeb ? "account.notifications.browserNote" : "account.notifications.lateNote")}
        </InfoRow>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ content: { gap: 10 }, banner: { marginHorizontal: -16, marginBottom: -8 } });
