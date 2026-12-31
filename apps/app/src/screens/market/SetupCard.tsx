import { type Href, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type MarketEmpty, model, type SetupCard as Setup, useMarket, useSetup } from "@/model";
import { Button } from "@/ui/Button";
import { Icon } from "@/ui/Icon";
import { IconButton } from "@/ui/IconButton";
import { ProgressBar } from "@/ui/Notes";
import { Text } from "@/ui/Text";
import { radius, useColours } from "@/ui/theme";
import { Tile } from "@/ui/Tile";
import { Touch } from "@/ui/Touch";

const cards = {
  "bring people": { copy: "bringPeople", href: "/bring" },
  "recovery key": { copy: "recoveryKey", href: "/account/recovery-key" },
  notifications: { copy: "notifications", href: "/account/notifications" },
  "first offer": { copy: "firstOffer", href: "/new-offer" },
} as const satisfies Record<Exclude<Setup["type"], "lookup">, { copy: string; href: Href }>;

type Place = { readonly onPanel?: boolean };

/** The one thing that helps most right now. */
export function SetupCard({ setup, onPanel }: Place & { readonly setup: Setup }) {
  if (setup.type === "lookup") return <LookupCard {...setup} onPanel={onPanel} />;
  return <TaskCard type={setup.type} onPanel={onPanel} />;
}

/** The empty market already has a button for the same thing. */
export const repeatsEmpty = ({ type }: Setup, empty: MarketEmpty | null) =>
  (empty === "no people" && type === "bring people") || (empty === "no offers" && type === "first offer");

/** Next to the market while no offer is open. */
export function SetupPanel() {
  const setup = useSetup();
  const { empty } = useMarket();
  return setup && !repeatsEmpty(setup, empty) && <SetupCard setup={setup} onPanel />;
}

function TaskCard({ type, onPanel = false }: Place & { readonly type: keyof typeof cards }) {
  const { t } = useI18n();
  const colours = useColours();
  const router = useRouter();
  const { copy, href } = cards[type];
  const open = async () => {
    // Its page says what to do when the system refuses.
    if (type === "notifications" && (await model.account.setNotifications(true)).ok) return;
    router.push(href);
  };
  return (
    <Tile style={[styles.card, onPanel && { backgroundColor: colours.page }]}>
      <View style={styles.head}>
        <Text variant="offerTitle" style={styles.title}>
          {t(`market.setupCard.${copy}.title`)}
        </Text>
        <View style={styles.close}>
          <IconButton
            icon="close"
            size={18}
            colour="ink2"
            label={t("market.setupCard.dismissA11y")}
            onPress={model.market.dismissSetup}
          />
        </View>
      </View>
      <Text colour="ink2">{t(`market.setupCard.${copy}.body`)}</Text>
      <Button
        kind="raised"
        small
        label={t(`market.setupCard.${copy}.action`)}
        onPress={() => void open()}
        style={styles.button}
      />
    </Tile>
  );
}

const lookupTitles = {
  running: "bringPeople.lookup.title",
  waiting: "bringPeople.lookup.directoryWaiting.title",
  "limit reached": "bringPeople.lookup.quotaReached.title",
} as const;

/** Contacts are being looked up while the user does something else. */
function LookupCard({ state, done, total, moreAt, onPanel = false }: Place & Extract<Setup, { type: "lookup" }>) {
  const { t, format } = useI18n();
  const router = useRouter();
  const title = t(lookupTitles[state]);
  const checked = t("bringPeople.lookup.progress", { done, total });
  const progress = moreAt === null ? checked : `${checked}. ${t("bringPeople.lookup.quotaReached.moreAt", { when: format.dayTime(moreAt) })}`;
  return (
    <Touch
      onPress={() => router.push("/bring/lookup")}
      aria-label={`${title}, ${progress}`}
      background={onPanel ? "page" : "tile"}
      style={styles.lookup}
    >
      <View style={styles.head}>
        <View style={styles.title}>
          <Text variant="offerTitle">{title}</Text>
          <Text colour="ink2">{progress}</Text>
        </View>
        <Icon name="next" size={20} colour="ink2" />
      </View>
      <ProgressBar part={done} all={total} />
    </Touch>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 4 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  title: { flex: 1 },
  close: { margin: -10 },
  button: { marginTop: 10 },
  lookup: { padding: 16, gap: 10, borderRadius: radius.card },
});
