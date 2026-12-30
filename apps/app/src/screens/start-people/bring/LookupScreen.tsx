import { type Href, Redirect, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type LookupServer, model, useLookup } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Crowd } from "@/ui/art/Crowd";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Intro, ProgressBar, SectionHeading } from "@/ui/Notes";
import { Row } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";
import { ServerStatus } from "../parts/ServerStatus";

const MARKET: Href = "/market";

/** The middle of the wide page is narrower than a form, because there is only one thing to look at. */
const NARROW = 512;

function Progress({ done, total }: { readonly done: number; readonly total: number }) {
  const { t } = useI18n();
  return (
    <View style={styles.progress} accessibilityLiveRegion="polite">
      <ProgressBar part={done} all={total} />
      <Text strong>{t("bringPeople.lookup.progress", { done, total })}</Text>
    </View>
  );
}

function Servers({ servers }: { readonly servers: readonly LookupServer[] }) {
  const { t } = useI18n();
  return (
    <>
      <SectionHeading>{t("account.network.title")}</SectionHeading>
      <Tile>
        {servers.map(({ name, answers }) => (
          <Row key={name} compact background="none">
            <Text strong>{name}</Text>
            <ServerStatus status={answers ? "connected" : "unreachable"} />
          </Row>
        ))}
      </Tile>
    </>
  );
}

/** Goes on in the background, so leaving is always possible. No names and no half result. */
export function LookupScreen() {
  const { t, format } = useI18n();
  const router = useRouter();
  const goBack = useGoBack("/bring");
  const lookup = useLookup();
  const toMarket = () => router.dismissTo(MARKET);

  if (lookup.state === "none") return <Redirect href="/bring" />;
  if (lookup.state === "finished") return <Redirect href="/bring/result" />;

  const isBusy = lookup.state === "limit reached" && !lookup.isMine;
  const { title, body, buttons } = {
    running: {
      title: t("bringPeople.lookup.title"),
      body: t("bringPeople.lookup.backgroundBody"),
      buttons: <Button kind="quiet" label={t("bringPeople.lookup.backgroundButton")} onPress={toMarket} />,
    },
    waiting: {
      title: t("bringPeople.lookup.directoryWaiting.title"),
      body: t("bringPeople.lookup.directoryWaiting.body"),
      buttons: (
        <>
          <Button label={t("bringPeople.lookup.directoryWaiting.retry")} onPress={model.phone.retryLookup} />
          <Button kind="text" label={t("bringPeople.lookup.backgroundButton")} onPress={toMarket} />
        </>
      ),
    },
    "limit reached": {
      title: t("bringPeople.lookup.quotaReached.title"),
      body: t(isBusy ? "bringPeople.lookup.quotaReached.tooManyNew" : "bringPeople.lookup.quotaReached.body"),
      buttons: <Button label={t("bringPeople.lookup.quotaReached.continue")} onPress={toMarket} />,
    },
    "verify again": {
      title: t("bringPeople.phone.title"),
      body: t("bringPeople.lookup.newCodeNeeded"),
      buttons: (
        <>
          <Button label={t("common.actions.continue")} onPress={() => router.push("/bring/phone")} />
          <Button kind="text" label={t("bringPeople.choose.skip")} onPress={toMarket} />
        </>
      ),
    },
  }[lookup.state];

  return (
    <Screen maxWidth={NARROW} header={<BackHeader onBack={goBack} />} footer={buttons}>
      <Crowd picture="alone" />
      <View style={styles.intro} accessibilityLiveRegion="polite">
        <Intro title={title}>{body}</Intro>
      </View>
      {"done" in lookup && <Progress done={lookup.done} total={lookup.total} />}
      {"servers" in lookup && <Servers servers={lookup.servers} />}
      {lookup.state === "limit reached" && lookup.moreAt !== null && (
        <Text strong style={styles.moreAt}>
          {t("bringPeople.lookup.quotaReached.moreAt", { when: format.dayTime(lookup.moreAt) })}
        </Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { paddingTop: 18 },
  moreAt: { paddingHorizontal: 4, paddingTop: 8 },
  progress: { gap: 8, paddingHorizontal: 4, paddingBottom: 8 },
});
