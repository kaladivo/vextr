import type { Href } from "expo-router";
import { usePathname } from "expo-router";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type Me, useAbout, useBackedUp, useMe, usePreferences } from "@/model";
import { MyPicture } from "@/shell/MyPicture";
import { askToInstall, type InstallWay, useInstallWay } from "@/shell/install";
import { useGoBack } from "@/shell/navigation";
import { BackHeader, MainHeader } from "@/ui/Header";
import { Icon, type IconName } from "@/ui/Icon";
import { Joined } from "@/ui/Joined";
import { TodoDot } from "@/ui/Notes";
import { arrow, Row, SettingsRow } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { radius, useRoom } from "@/ui/theme";
import { Touch } from "@/ui/Touch";
import { Spread } from "../parts/Spread";
import { shortNpub } from "../parts/shorten";
import { viaKeys } from "./nostrWords";
import { useInstallTitle } from "./InstallScreen";
import { PhoneStatus } from "./PhoneStatus";
import { useOpenPage } from "./useOpenPage";
import { usePreferenceWords } from "./preferences";

function MyDetails({ phones, nostr }: Pick<Me, "phones" | "nostr">) {
  const { t } = useI18n();
  return (
    <>
      {phones.map((phone) => (
        <View key={phone.id} style={styles.detail}>
          <Icon name="phone" size={20} colour="ink2" />
          <View style={styles.grow}>
            <Spread>
              <Text strong>{phone.number}</Text>
              <PhoneStatus verified={phone.verified} />
            </Spread>
          </View>
        </View>
      ))}
      {nostr && (
        <View style={styles.detail}>
          <Icon name="nodes" size={20} colour="ink2" />
          <View style={styles.grow}>
            <Spread>
              <Text strong>{shortNpub(nostr.npub)}</Text>
              <Text variant="meta" colour="ink2">
                {t(viaKeys[nostr.via])}
              </Text>
            </Spread>
          </View>
        </View>
      )}
    </>
  );
}

function MeCard() {
  const { t } = useI18n();
  const me = useMe();
  const { isWide } = useRoom();
  const pathname = usePathname();
  const { open } = useOpenPage();
  const isSelected = isWide && (pathname === "/account" || pathname === "/account/me");
  const ink = isSelected ? "onsoft" : "ink";
  const ink2 = isSelected ? "onsoft2" : "ink2";
  const mainPhone = me.phones.find(({ isMain }) => isMain)?.number;
  return (
    <Touch
      onPress={() => open("/account/me")}
      href="/account/me"
      aria-selected={isSelected}
      aria-label={[t("account.me.heading"), me.name, mainPhone].filter(Boolean).join(", ")}
      background={isSelected ? "soft" : "tile"}
      style={styles.me}
    >
      <View style={styles.meHead}>
        <MyPicture size={isWide ? 48 : 64} />
        <View style={styles.grow}>
          <Text variant={isWide ? "large" : "detailTitle"} strong colour={me.name === null ? ink2 : ink}>
            {me.name ?? t("account.me.namePlaceholder")}
          </Text>
          {(!isWide || mainPhone !== undefined) && (
            <Text variant="meta" colour={ink2}>
              {isWide ? mainPhone : t("account.me.helper")}
            </Text>
          )}
        </View>
        {!isWide && <Icon name="edit" size={18} colour="ink2" />}
      </View>
      {!isWide && <MyDetails {...me} />}
    </Touch>
  );
}

function BackupState() {
  const { t } = useI18n();
  const isBackedUp = useBackedUp();
  return (
    <View style={styles.backup}>
      {isBackedUp ? <Icon name="check" size={16} colour="ok" /> : <TodoDot />}
      <Text variant="meta" strong colour={isBackedUp ? "ok" : "ink"}>
        {t(isBackedUp ? "account.recovery.backedUp" : "account.recovery.notBackedUp")}
      </Text>
    </View>
  );
}

/** With large text the value goes under the name, which would break in the middle of a word next to it. */
function ValueRow(row: ComponentProps<typeof SettingsRow>) {
  const { isNarrow } = useRoom();
  if (!isNarrow) return <SettingsRow {...row} />;
  const { icon, label, value, ...rest } = row;
  return (
    <Row {...rest} compact leading={<Icon name={icon} size={20} colour="ink2" />} trailing={arrow}>
      <Text strong>{label}</Text>
      {typeof value === "string" ? <Text colour="ink2">{value}</Text> : value}
    </Row>
  );
}

function InstallRow({ way }: { readonly way: InstallWay }) {
  const { isOpen, open } = useOpenPage();
  const isAsked = way === "prompt";
  return (
    <SettingsRow
      icon="phone"
      label={useInstallTitle(way)}
      {...(!isAsked && { href: "/account/install", selected: isOpen("/account/install") })}
      onPress={isAsked ? askToInstall : () => open("/account/install")}
    />
  );
}

export function AccountScreen() {
  const { t } = useI18n();
  const { hasRail } = useRoom();
  const goBack = useGoBack("/market");
  const preferences = usePreferences();
  const preferenceWords = usePreferenceWords();
  const { version } = useAbout();
  const { isOpen, open } = useOpenPage();
  const installWay = useInstallWay();
  const page = (icon: IconName, label: string, href: Extract<Href, string>) => ({
    icon,
    label,
    href,
    selected: isOpen(href),
    onPress: () => open(href),
  });
  return (
    <Screen
      header={
        hasRail ? (
          <MainHeader tabs={[{ label: t("account.title"), chosen: true, onPress: () => {} }]} />
        ) : (
          <BackHeader title={t("account.title")} onBack={goBack} />
        )
      }
      contentStyle={styles.groups}
    >
      <MeCard />
      <Joined>
        <ValueRow {...page("key", t("account.recovery.title"), "/account/recovery-key")} value={<BackupState />} />
        <SettingsRow {...page("bell", t("account.notifications.title"), "/account/notifications")} />
        <SettingsRow {...page("server", t("account.network.title"), "/account/network")} />
        {installWay && <InstallRow way={installWay} />}
      </Joined>
      <Joined>
        <ValueRow
          {...page("half", t("account.preferences.appearance"), "/account/preference/appearance")}
          value={preferenceWords(preferences.appearance)}
        />
        <ValueRow
          {...page("cash", t("account.preferences.currency"), "/account/preference/currency")}
          value={preferenceWords(preferences.currency)}
        />
        <ValueRow
          {...page("words", t("account.preferences.language"), "/account/preference/language")}
          value={preferenceWords(preferences.language)}
        />
      </Joined>
      <Joined>
        <SettingsRow {...page("help", t("account.about.helpTitle"), "/account/help")} />
        <SettingsRow {...page("hidden", t("account.about.privacyTitle"), "/account/privacy")} />
        <SettingsRow {...page("check", t("account.safety.title"), "/account/safety")} />
        <SettingsRow {...page("message", t("account.contact.title"), "/account/contact")} />
      </Joined>
      <Joined>
        <SettingsRow {...page("leave", t("account.logOut.action"), "/account/log-out")} />
        <SettingsRow danger {...page("trash", t("account.deleteAccount.action"), "/account/delete")} />
      </Joined>
      <Text variant="meta" colour="ink2" centred>
        {t("account.about.version", { version })}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  groups: { gap: 10 },
  me: { borderRadius: radius.card, paddingVertical: 14, paddingHorizontal: 14, gap: 14 },
  meHead: { flexDirection: "row", alignItems: "center", gap: 14 },
  detail: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 38 },
  backup: { flexDirection: "row", alignItems: "center", gap: 6 },
});
