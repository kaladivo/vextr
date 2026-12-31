import { type Href, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { useContacts, useLogin, useLookup, useVerification } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Crowd } from "@/ui/art/Crowd";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Icon, type IconName } from "@/ui/Icon";
import { Intro } from "@/ui/Notes";
import { arrow } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { radius, useColours, useRoom } from "@/ui/theme";
import { Touch } from "@/ui/Touch";
import { TWO_COLUMNS } from "../parts/Columns";
import { JoinClubSheet } from "../people/JoinClubSheet";

type Door = {
  readonly icon: IconName;
  readonly title: string;
  readonly gives: string;
  readonly needs: string;
  /** What came of it, once somebody went through. It stays open for changes. */
  readonly result?: string | null;
  readonly isRunning?: boolean;
  readonly onPress: () => void;
};

function DoorCard({ icon, title, gives, needs, result = null, isRunning = false, onPress }: Door) {
  const colours = useColours();
  const { isWide } = useRoom();
  return (
    <Touch
      onPress={onPress}
      aria-label={[title, result, gives, needs].filter(Boolean).join(", ")}
      background="tile"
      style={[styles.door, isWide && styles.tall]}
    >
      <View style={[styles.icon, { backgroundColor: colours.raised }]}>
        <Icon name={icon} size={26} />
      </View>
      <View style={[styles.words, isWide && styles.tallWords]}>
        <Text variant="offerTitle">{title}</Text>
        <Text>{gives}</Text>
        <View style={[styles.last, isWide && styles.atEnd]}>
          {result !== null && <Icon name={isRunning ? "time" : "check"} size={16} colour={isRunning ? "ink2" : "ok"} />}
          <Text
            variant="meta"
            strong={result !== null}
            colour={result === null ? "ink2" : isRunning ? "ink" : "ok"}
            style={styles.lastWords}
          >
            {result ?? needs}
          </Text>
          {isWide && arrow}
        </View>
      </View>
      {!isWide && arrow}
    </Touch>
  );
}

const usePhoneDoor = (): Pick<Door, "result" | "isRunning"> & { readonly to: Href } => {
  const { t } = useI18n();
  const { step } = useVerification();
  const lookup = useLookup();
  const contacts = useContacts("");
  if (step === "code") return { result: null, to: "/bring/code" };
  if (step === "number") return { result: null, to: "/bring/phone" };
  if (lookup.state === "running" || lookup.state === "waiting" || lookup.state === "limit reached")
    return {
      result: t("bringPeople.lookup.progress", { done: lookup.done, total: lookup.total }),
      isRunning: true,
      to: "/bring/lookup",
    };
  if (contacts.state !== "ready") return { result: t("account.me.verified"), to: "/bring/contacts" };
  return {
    result: t("bringPeople.contacts.picker.selectedCount", { count: contacts.selected }),
    to: "/bring/contacts",
  };
};

/** Four doors. The first needs nothing but a friend. `isAfterPeople` when back is enough to leave. */
export function BringScreen({ isAfterPeople }: { readonly isAfterPeople: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const { isWide } = useRoom();
  const [isJoining, setIsJoining] = useState(false);
  const goBack = useGoBack(isAfterPeople ? "/people" : "/market");
  const { to: phonePage, ...phoneDoor } = usePhoneDoor();
  const isSignedIn = useLogin().state === "signed in";
  return (
    <Screen
      maxWidth={TWO_COLUMNS}
      header={
        <BackHeader
          onBack={goBack}
          action={!isAfterPeople && <Button small kind="text" label={t("bringPeople.choose.skip")} onPress={goBack} />}
        />
      }
    >
      <Crowd picture={isWide ? "row" : "three"} height={isWide ? 236 : 170} />
      <View style={styles.intro}>
        <Intro title={t("bringPeople.choose.title")}>{t("bringPeople.choose.subtitle")}</Intro>
      </View>
      <View style={[styles.doors, isWide && styles.sideBySide]}>
        <DoorCard
          icon="qr"
          title={t("bringPeople.choose.qr.title")}
          gives={t("bringPeople.choose.qr.gives")}
          needs={t("bringPeople.choose.qr.needs")}
          onPress={() => router.push("/bring/qr")}
        />
        <DoorCard
          icon="people"
          title={t("bringPeople.choose.club.title")}
          gives={t("bringPeople.choose.club.gives")}
          needs={t("bringPeople.choose.club.needs")}
          onPress={() => setIsJoining(true)}
        />
        <DoorCard
          icon="phone"
          title={t("bringPeople.choose.phone.title")}
          gives={t("bringPeople.choose.phone.gives")}
          needs={t("bringPeople.choose.phone.needs")}
          {...phoneDoor}
          onPress={() => router.push(phonePage)}
        />
        <DoorCard
          icon="nodes"
          title={t("bringPeople.choose.nostr.title")}
          gives={t("bringPeople.choose.nostr.gives")}
          needs={t("bringPeople.choose.nostr.needs")}
          result={isSignedIn ? t("account.network.status.connected") : null}
          onPress={() => router.push(isSignedIn ? "/bring/follows" : "/bring/nostr")}
        />
      </View>
      <JoinClubSheet open={isJoining} onClose={() => setIsJoining(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { paddingTop: 18 },
  doors: { gap: 8 },
  sideBySide: { flexDirection: "row", gap: 12 },
  door: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: radius.card,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  tall: {
    flexDirection: "column",
    alignItems: "flex-start",
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    paddingVertical: 20,
    paddingHorizontal: 20,
    minHeight: 240,
  },
  icon: { width: 56, height: 56, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 0, gap: 1 },
  tallWords: { flexBasis: "auto", alignSelf: "stretch" },
  atEnd: { marginTop: "auto", paddingTop: 12 },
  last: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 5 },
  lastWords: { flex: 1 },
});
