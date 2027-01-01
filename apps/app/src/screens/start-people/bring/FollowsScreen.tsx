import type { ListRenderItemInfo } from "@shopify/flash-list";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type Follow, model, useFollows, useLogin } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Crowd } from "@/ui/art/Crowd";
import { Button } from "@/ui/Button";
import { SearchField } from "@/ui/Field";
import { BackHeader } from "@/ui/Header";
import { ErrorLine, Intro } from "@/ui/Notes";
import { PersonRow } from "@/ui/PersonRows";
import { ContactPicture, ShowPictures } from "../parts/ContactPicture";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { PickPeople } from "../parts/PickPeople";
import { shortNpub } from "../parts/shorten";
import { SwitchPerson } from "../parts/SwitchPerson";
import { Waiting } from "../parts/Waiting";
import { PrivateLists } from "./PrivateLists";

const setChosen = (id: string, isChosen: boolean) => model.nostr.choose([id], isChosen);

function FollowRow({ item: { id, name, npub, chosen, isAdded, isFriend } }: ListRenderItemInfo<Follow>) {
  const { t } = useI18n();
  if (isFriend || isAdded)
    return (
      <PersonRow
        picture={<ContactPicture id={id} name={name} />}
        name={name}
        note={t(isFriend ? "common.connection.directFriend" : "people.friendDetail.noAnswerYet")}
      />
    );
  return (
    <SwitchPerson
      id={id}
      name={name}
      note={shortNpub(npub)}
      on={chosen}
      spokenLabel={t("bringPeople.contacts.picker.includeA11y", { name })}
      onChange={setChosen}
    />
  );
}

const renderFollow = (info: ListRenderItemInfo<Follow>) => <FollowRow {...info} />;

type Failure = Exclude<Awaited<ReturnType<typeof model.nostr.addChosen>>, { ok: true }>["reason"];

const useFailureWords = () => {
  const { t } = useI18n();
  return (reason: Failure) =>
    ({
      "nobody chosen": t("bringPeople.nostr.follows.subtitle"),
      offline: t("everywhere.errors.network"),
      "directory unavailable": t("bringPeople.nostr.directorySilent"),
      "limit reached": t("bringPeople.lookup.quotaReached.body"),
    })[reason];
};

function Added({ onVextr }: { readonly onVextr: number }) {
  const { t } = useI18n();
  const router = useRouter();
  const openMarket = () => router.dismissTo("/market");
  const isAnybodyHere = onVextr > 0;
  return (
    <Screen
      header={<BackHeader />}
      footer={
        isAnybodyHere ? (
          <Button label={t("bringPeople.result.openMarket")} onPress={openMarket} />
        ) : (
          <>
            <Button label={t("bringPeople.result.inviteFriends")} onPress={() => router.push("/bring/qr")} />
            <Button kind="text" label={t("bringPeople.result.openMarket")} onPress={openMarket} />
          </>
        )
      }
    >
      <Crowd picture={isAnybodyHere ? "five" : "alone"} />
      <View style={styles.intro}>
        <Intro
          title={
            isAnybodyHere
              ? t("bringPeople.result.foundOnVextr", { count: onVextr })
              : t("bringPeople.nostr.follows.noneOnVextr")
          }
        >
          {isAnybodyHere ? t("bringPeople.nostr.follows.mutualNote") : undefined}
        </Intro>
      </View>
    </Screen>
  );
}

/** The people I follow or have in a private list. Nobody is chosen before I say so. */
export function FollowsScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const goBack = useGoBack("/bring");
  const failureWords = useFailureWords();
  const isSignedIn = useLogin().state === "signed in";
  const [search, setSearch] = useState("");
  const follows = useFollows(search);
  const [isAdding, setIsAdding] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [added, setAdded] = useState<{ readonly onVextr: number } | null>(null);

  if (!isSignedIn) return <Redirect href="/bring/nostr" />;
  if (added) return <Added {...added} />;

  const add = async () => {
    setIsAdding(true);
    setFailure(null);
    const outcome = await model.nostr.addChosen();
    setIsAdding(false);
    if (outcome.ok) setAdded(outcome.value);
    else setFailure(outcome.reason);
  };

  const header = (
    <BackHeader
      onBack={goBack}
      action={<Button small kind="text" label={t("bringPeople.nostr.skip")} onPress={goBack} />}
    />
  );
  const intro = <Intro title={t("bringPeople.nostr.follows.title")}>{t("bringPeople.nostr.follows.subtitle")}</Intro>;

  if (follows.state !== "ready")
    return (
      <Screen
        header={header}
        footer={
          follows.state === "failed" ? (
            <Button label={t("common.actions.retry")} onPress={model.nostr.retryFollows} />
          ) : follows.state === "none" ? (
            <Button label={t("bringPeople.contacts.denied.useQr")} onPress={() => router.push("/bring/qr")} />
          ) : undefined
        }
      >
        {intro}
        {follows.state === "loading" && (
          <>
            <Waiting>{t("bringPeople.nostr.follows.loading")}</Waiting>
            <PrivateLists isLoading />
          </>
        )}
        {follows.state === "failed" && (
          <>
            <View style={styles.failed}>
              <ErrorLine>
                {t(follows.reason === "offline" ? "everywhere.errors.network" : "bringPeople.nostr.follows.noAnswer")}
              </ErrorLine>
            </View>
            <PrivateLists />
          </>
        )}
        {follows.state === "none" && (
          <>
            <Text style={styles.none}>{t("bringPeople.nostr.follows.empty")}</Text>
            <PrivateLists />
          </>
        )}
      </Screen>
    );

  return (
    <PickPeople
      people={follows.rows}
      renderPerson={renderFollow}
      header={header}
      intro={
        <>
          {intro}
          <ShowPictures ids={follows.rows.map(({ id }) => id)} />
          <PrivateLists />
        </>
      }
      search={
        <SearchField
          label={t("bringPeople.nostr.follows.searchPlaceholder")}
          clearLabel={t("common.a11y.clearSearch")}
          value={search}
          onChange={setSearch}
        />
      }
      status={
        <View style={styles.count}>
          <Text strong>{t("bringPeople.nostr.follows.selectedCount", { count: follows.chosen })}</Text>
        </View>
      }
      button={
        <>
          {failure && <ErrorLine>{failureWords(failure)}</ErrorLine>}
          <Button
            label={t("bringPeople.nostr.follows.addSelected")}
            busy={isAdding}
            disabled={follows.chosen === 0}
            onPress={add}
          />
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  intro: { paddingTop: 18 },
  none: { paddingHorizontal: 4, paddingBottom: 12 },
  failed: { paddingBottom: 12 },
  count: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4, marginTop: 8 },
});
