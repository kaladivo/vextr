import type { ListRenderItemInfo } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type ContactRow, type Contacts, type Id, model, useContacts, useReview } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Crowd } from "@/ui/art/Crowd";
import { Button } from "@/ui/Button";
import { SearchField } from "@/ui/Field";
import { BackHeader } from "@/ui/Header";
import { InfoRow, Intro } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { useRoom } from "@/ui/theme";
import { PickPeople } from "../parts/PickPeople";
import { SwitchPerson } from "../parts/SwitchPerson";
import { Waiting } from "../parts/Waiting";
import { AddContacts } from "./AddContacts";

const hasNoAddressBook = Platform.OS === "web";

type Ready = Extract<Contacts, { state: "ready" }>;

type Include = (ids: "everyone" | readonly Id[], isIncluded: boolean) => void;

const include: Include = (ids, isIncluded) => model.phone.leaveOut(ids, !isIncluded);

/** After lost blocks nobody is chosen for me. The choice counts when it is confirmed. */
const useReviewed = (search: string) => {
  const [chosen, setChosen] = useState<ReadonlySet<Id>>(new Set());
  const everyone = useReview("");
  const found = useReview(search);
  const change: Include = (ids, isIncluded) => {
    const next = new Set(chosen);
    const changed = ids === "everyone" ? (everyone.state === "ready" ? everyone.rows.map(({ id }) => id) : []) : ids;
    for (const id of changed) {
      if (isIncluded) next.add(id);
      else next.delete(id);
    }
    setChosen(next);
  };
  const contacts: Contacts =
    found.state === "ready"
      ? { ...found, selected: chosen.size, rows: found.rows.map((row) => ({ ...row, leftOut: !chosen.has(row.id) })) }
      : found;
  return { contacts, chosen: [...chosen], include: change };
};

function Contact({
  item: { id, name, number, leftOut, isFriend },
  onInclude,
}: {
  readonly item: ContactRow;
  readonly onInclude: Include;
}) {
  const { t } = useI18n();
  return (
    <SwitchPerson
      id={id}
      name={name}
      note={[isFriend && t("common.connection.directFriend"), leftOut ? t("bringPeople.contacts.picker.leftOut") : number]
        .filter(Boolean)
        .join(" · ")}
      on={!leftOut}
      spokenLabel={t("bringPeople.contacts.picker.includeA11y", { name })}
      onChange={(_, isOn) => onInclude([id], isOn)}
    />
  );
}

function Picker({
  contacts,
  isReview,
  search,
  onInclude,
  onSearch,
  onBack,
  onAdd,
  onDone,
}: {
  readonly contacts: Ready;
  readonly isReview: boolean;
  readonly search: string;
  readonly onInclude: Include;
  readonly onSearch: (text: string) => void;
  readonly onBack: () => void;
  readonly onAdd: () => void;
  readonly onDone: () => void;
}) {
  const { t } = useI18n();
  const { selected, total, limited, rows } = contacts;
  const areAllOn = selected === total;
  return (
    <PickPeople
      people={rows}
      renderPerson={({ item }: ListRenderItemInfo<ContactRow>) => <Contact item={item} onInclude={onInclude} />}
      header={
        <BackHeader
          onBack={onBack}
          action={
            hasNoAddressBook &&
            !isReview && <Button small kind="text" label={t("bringPeople.contacts.web.title")} onPress={onAdd} />
          }
        />
      }
      intro={<Intro title={t("bringPeople.contacts.picker.title")}>{t(isReview ? "start.loading.reviewContacts.pickerNote" : "bringPeople.contacts.picker.subtitle")}</Intro>}
      search={
        <SearchField
          label={t("bringPeople.contacts.picker.searchPlaceholder")}
          clearLabel={t("common.a11y.clearSearch")}
          value={search}
          onChange={onSearch}
        />
      }
      status={
        <>
          {limited && (
            <View style={styles.limited}>
              <InfoRow icon="alert" title={t("bringPeople.contacts.limited.title")}>
                {t("bringPeople.contacts.limited.body")}
              </InfoRow>
              <Button
                small
                kind="quiet"
                label={t("bringPeople.contacts.limited.manage")}
                onPress={model.phone.chooseContacts}
              />
            </View>
          )}
          <View style={styles.count}>
            <Text strong style={styles.grow}>
              {t("bringPeople.contacts.picker.selectedCount", { count: selected })}
            </Text>
            <Button
              small
              kind="text"
              label={t(areAllOn ? "bringPeople.contacts.picker.clearAll" : "bringPeople.contacts.picker.selectAll")}
              onPress={() => onInclude("everyone", !areAllOn)}
              style={styles.all}
            />
          </View>
        </>
      }
      button={
        isReview && selected === 0 ? (
          <Button kind="quiet" label={t("start.loading.reviewContacts.skip")} onPress={onDone} />
        ) : (
          <Button label={t("bringPeople.contacts.picker.submit")} disabled={selected === 0} onPress={onDone} />
        )
      }
    />
  );
}

/** Nothing is looked up before the button. `onDone` replaces the lookup, when the account is still being restored. */
export function ContactsScreen({
  onBack,
  onDone,
}: {
  readonly onBack?: () => void;
  readonly onDone?: (chosen: readonly Id[]) => void;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const { isWide } = useRoom();
  const goBack = useGoBack("/bring");
  const [search, setSearch] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const isReview = onDone !== undefined;
  const [known, reviewed] = [useContacts(search), useReviewed(search)];
  const contacts = isReview ? reviewed.contacts : known;

  const back = onBack ?? goBack;
  const skip = () => (onDone ? onDone([]) : router.dismissTo("/market"));
  const finish = () => {
    if (onDone) return onDone(reviewed.chosen);
    model.phone.startLookup();
    router.replace("/bring/lookup");
  };
  const useQr = () => router.push("/bring/qr");

  if (contacts.state === "no address book" || isAdding)
    return (
      <AddContacts
        onBack={isAdding && contacts.state === "ready" ? () => setIsAdding(false) : back}
        onAdded={() => setIsAdding(false)}
      />
    );

  if (contacts.state === "ready")
    return (
      <Picker
        contacts={contacts}
        isReview={isReview}
        search={search}
        onInclude={isReview ? reviewed.include : include}
        onSearch={setSearch}
        onBack={back}
        onAdd={() => setIsAdding(true)}
        onDone={finish}
      />
    );

  if (contacts.state === "loading")
    return (
      <Screen header={<BackHeader onBack={back} />}>
        <Waiting />
      </Screen>
    );

  const canUseQr = !isReview;
  const { title, body, buttons } = {
    "not asked": {
      title: t("bringPeople.contacts.explainer.title"),
      body: t("bringPeople.contacts.explainer.body"),
      buttons: (
        <>
          <Button label={t("bringPeople.contacts.explainer.allow")} onPress={model.phone.readContacts} />
          <Button kind="text" label={t("bringPeople.contacts.explainer.skip")} onPress={skip} />
        </>
      ),
    },
    denied: {
      title: t("bringPeople.contacts.denied.title"),
      body: t("bringPeople.contacts.denied.body"),
      buttons: (
        <>
          <Button label={t("bringPeople.contacts.denied.openSettings")} onPress={model.app.openSystemSettings} />
          {canUseQr ? (
            <Button kind="text" label={t("bringPeople.contacts.denied.useQr")} onPress={useQr} />
          ) : (
            <Button kind="text" label={t("bringPeople.contacts.explainer.skip")} onPress={skip} />
          )}
        </>
      ),
    },
    "none found": {
      title: t("bringPeople.contacts.noneFound.title"),
      body: t("bringPeople.contacts.noneFound.body"),
      buttons: (
        <>
          {canUseQr ? (
            <Button label={t("bringPeople.contacts.noneFound.useQr")} onPress={useQr} />
          ) : (
            <Button label={t("bringPeople.contacts.explainer.skip")} onPress={skip} />
          )}
          <Button kind="text" label={t("bringPeople.contacts.noneFound.retry")} onPress={model.phone.readContacts} />
        </>
      ),
    },
  }[contacts.state];

  return (
    <Screen header={<BackHeader onBack={back} />} footer={buttons}>
      <Crowd picture={contacts.state === "not asked" ? "five" : "alone"} />
      <View style={isWide ? styles.wideIntro : styles.intro}>
        <Intro title={title}>{body}</Intro>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  limited: { gap: 10, alignItems: "flex-start", paddingTop: 4 },
  count: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", minHeight: 44, paddingLeft: 4, marginTop: 8 },
  all: { paddingHorizontal: 8, marginRight: -4 },
  grow: { flexGrow: 1 },
  intro: { paddingTop: 18 },
  wideIntro: { paddingTop: 24 },
});
