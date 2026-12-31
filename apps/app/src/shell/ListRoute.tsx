import type { ReactNode } from "react";
import { Dimensions, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Svg from "react-native-svg";
import { useI18n } from "@/i18n";
import { useChats, useClubs, useMarket, useMyOffers, usePeople } from "@/model";
import { cast } from "@/ui/art/cast";
import { StandingPerson } from "@/ui/art/Crowd";
import { Text } from "@/ui/Text";
import { radius, useColours, usePane, useRoom } from "@/ui/theme";
import type { Section } from "./sections";

const screen = Dimensions.get("screen");
const isPhone = Platform.OS !== "web" && Math.min(screen.width, screen.height) < 600;

/**
 * On a phone the tabs hold the lists, so that the system moves between the pages. Everywhere else the shell holds them,
 * or a list would start again when a window gets another shape.
 */
export const useListsInShell = () => useRoom().isWide || !isPhone;

/** The list on a phone. On a wide screen the shell shows it, and this is what stands next to it. */
export function ListRoute({
  section,
  panel,
  children,
}: {
  readonly section: Section;
  /** Under the words, for example what to set up. */
  readonly panel?: ReactNode;
  readonly children: ReactNode;
}) {
  const { isWide } = useRoom();
  const isInShell = useListsInShell();
  if (!isInShell) return children;
  if (!isWide) return null;
  return (
    <NothingOpen>
      {section === "market" && <PickOffer />}
      {section === "my-offers" && <PickMyOffer />}
      {section === "chats" && <PickChat />}
      {section === "people" && <PickPerson />}
      {panel !== undefined && <View style={styles.panel}>{panel}</View>}
    </NothingOpen>
  );
}

function PickOffer() {
  const { t } = useI18n();
  return useMarket().empty === null && <Pick>{t("market.pick")}</Pick>;
}

function PickMyOffer() {
  const { t } = useI18n();
  const { active, paused, ended } = useMyOffers();
  return active.length + paused.length + ended.length > 0 && <Pick>{t("market.pickMyOffer")}</Pick>;
}

function PickChat() {
  const { t } = useI18n();
  const { isLoading, empty } = useChats("");
  return !isLoading && empty === null && <Pick>{t("chats.pick")}</Pick>;
}

function PickPerson() {
  const { t } = useI18n();
  const { friends } = usePeople();
  const clubs = useClubs();
  return friends + clubs.length > 0 && <Pick>{t("people.pick")}</Pick>;
}

function Pick({ children }: { readonly children: string }) {
  return (
    <Text variant="heading" level={2} centred style={styles.pick}>
      {children}
    </Text>
  );
}

/** Three hidden people at the bottom of a quiet panel. */
function NothingOpen({ children }: { readonly children: ReactNode }) {
  const colours = useColours();
  const { height: window } = useWindowDimensions();
  const { width, left, right } = usePane();
  const { hidesArt } = useRoom();
  const size = Math.min(window * 0.3, width * 0.4);
  return (
    <View style={[styles.room, { paddingLeft: left, paddingRight: right, backgroundColor: colours.page }]}>
      <View style={[styles.tile, { backgroundColor: colours.tile }]}>
        <ScrollView contentContainerStyle={styles.scrolled}>
          <View style={styles.content}>{children}</View>
          {!hidesArt && (
            <Svg width={size * 2.8} height={size * 1.06} viewBox="-31 -6 280 106" aria-hidden>
              <StandingPerson look={cast.stoneCurls} x={-9} y={14} size={86} />
              <StandingPerson look={cast.beret} x={141} y={14} size={86} />
              <StandingPerson look={cast.redHelmet} x={59} y={0} size={100} />
            </Svg>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, paddingVertical: 16 },
  tile: { flex: 1, borderRadius: radius.art, overflow: "hidden" },
  scrolled: { flexGrow: 1, alignItems: "center" },
  content: { flexGrow: 1, width: "100%", alignItems: "center", justifyContent: "center", gap: 24, padding: 24 },
  pick: { maxWidth: 360 },
  panel: { width: "100%", maxWidth: 420 },
});
