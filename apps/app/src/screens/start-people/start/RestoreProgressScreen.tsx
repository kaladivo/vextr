import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type Id, model, useReview, useSession } from "@/model";
import type { RestoreStep } from "@/model/session";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";
import { Crowd } from "@/ui/art/Crowd";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import type { IconName } from "@/ui/Icon";
import { Icon } from "@/ui/Icon";
import { Joined } from "@/ui/Joined";
import { Intro } from "@/ui/Notes";
import { Row } from "@/ui/Row";
import { Text } from "@/ui/Text";
import { useRoom } from "@/ui/theme";
import { ContactsScreen } from "../bring/ContactsScreen";
import { openedInvite } from "../parts/openedInvite";
import { Waiting } from "../parts/Waiting";
import { StartFrame } from "./StartFrame";

const { cancelRestore, finishRestore, keepWaiting, startFresh } = model.session;

/** An invite that was opened in this browser before the restore is shown again. */
const useFinish = () => {
  const router = useRouter();
  return () => {
    finishRestore();
    if (openedInvite()) router.push("/invite");
  };
};

/** Friends who are not chosen are removed, so it asks when there are some. */
const useKeepOnly = () => {
  const { t } = useI18n();
  const finish = useFinish();
  const everyone = useReview("");
  const [chosen, setChosen] = useState<readonly Id[]>([]);
  const [isAsking, setIsAsking] = useState(false);
  const removed = (ids: readonly Id[]) =>
    everyone.state === "ready" ? everyone.rows.filter(({ id, isFriend }) => isFriend && !ids.includes(id)).length : 0;
  const confirm = (ids: readonly Id[]) => {
    model.phone.finishReview(ids);
    finish();
  };
  return {
    keepOnly(ids: readonly Id[]) {
      if (removed(ids) === 0) return confirm(ids);
      setChosen(ids);
      setIsAsking(true);
    },
    question: (
      <ConfirmSheet
        open={isAsking}
        onClose={() => setIsAsking(false)}
        title={t("start.loading.reviewContacts.removeConfirm.title", { count: removed(chosen) })}
        body={t("start.loading.reviewContacts.removeConfirm.body")}
        confirm={t("start.loading.reviewContacts.removeConfirm.confirm")}
        danger
        onConfirm={() => confirm(chosen)}
      />
    ),
  };
};

function Found({ friends, offers, chats }: Extract<RestoreStep, { type: "found" }>) {
  const { t } = useI18n();
  const rows: readonly (readonly [IconName, string])[] = [
    ["people", t("start.loading.found.friends", { count: friends })],
    ["market", t("start.loading.found.offers", { count: offers })],
    ["chats", t("start.loading.found.chats", { count: chats })],
  ];
  return (
    <Joined>
      {rows.map(([icon, text]) => (
        <Row key={icon} compact leading={<Icon name={icon} size={20} colour="ink2" />}>
          <Text variant="large" strong>
            {text}
          </Text>
        </Row>
      ))}
    </Joined>
  );
}

export function RestoreProgressScreen() {
  const { t } = useI18n();
  const { isWide } = useRoom();
  const session = useSession();
  const [isChoosing, setIsChoosing] = useState(false);
  const finish = useFinish();
  const { keepOnly, question } = useKeepOnly();
  if (session.state !== "restoring") return null;
  const { step } = session;

  if (step.type === "review contacts" && isChoosing)
    return (
      <>
        <ContactsScreen onBack={() => setIsChoosing(false)} onDone={keepOnly} />
        {question}
      </>
    );

  const { title, body, buttons } = {
    searching: { title: t("start.loading.title"), body: t("start.loading.body"), buttons: undefined },
    "nothing yet": {
      title: t("start.loading.nothingFound.title"),
      body: t("start.loading.nothingFound.body"),
      buttons: (
        <>
          <Button label={t("start.loading.nothingFound.keepWaiting")} onPress={keepWaiting} />
          <Button kind="text" label={t("start.loading.nothingFound.startFresh")} onPress={startFresh} />
        </>
      ),
    },
    unreachable: {
      title: t("start.loading.error.title"),
      body: t("start.loading.error.body"),
      buttons: <Button label={t("start.loading.error.retry")} onPress={keepWaiting} />,
    },
    found: {
      title: t("start.loading.found.title"),
      body: t("start.loading.found.body"),
      buttons: <Button label={t("start.loading.found.openMarket")} onPress={finish} />,
    },
    "review contacts": {
      title: t("start.loading.reviewContacts.title"),
      body: t("start.loading.reviewContacts.body"),
      buttons: (
        <>
          <Button label={t("start.loading.reviewContacts.button")} onPress={() => setIsChoosing(true)} />
          <Button kind="text" label={t("start.loading.reviewContacts.skip")} onPress={() => keepOnly([])} />
        </>
      ),
    },
  }[step.type];

  return (
    <StartFrame header={<BackHeader {...(step.type !== "found" && { onBack: cancelRestore })} />} footer={buttons}>
      {!isWide && <Crowd picture={step.type === "found" ? "five" : "alone"} />}
      <View style={styles.intro} accessibilityLiveRegion="polite">
        <Intro title={title}>{body}</Intro>
      </View>
      {step.type === "searching" && <Waiting />}
      {step.type === "found" && <Found {...step} />}
      {question}
    </StartFrame>
  );
}

const styles = StyleSheet.create({ intro: { paddingTop: 18 } });
