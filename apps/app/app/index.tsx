import {
  type KyselyNotNull,
  Mnemonic,
  NonEmptyTrimmedString100,
} from "@evolu/common";
import { FlashList } from "@shopify/flash-list";
import { runCryptoSelfCheck } from "@vextr/core";
import { reloadAppAsync } from "expo";
import { Suspense, use, useState, useSyncExternalStore } from "react";
import { Button, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  createQuery,
  evoluError,
  EvoluContext,
  evoluPromise,
  syncState,
  useEvolu,
  useOwnerSyncStatus,
  useQuery,
} from "@/evolu/evolu";
import { writeOwnerMnemonic } from "@/evolu/ownerMnemonic";

const allNotes = createQuery((db) =>
  db
    .selectFrom("note")
    .select(["id", "text"])
    .where("text", "is not", null)
    .$narrowType<{ text: KyselyNotNull }>()
    .orderBy("createdAt", "desc"),
);

const selfCheckResult = (() => {
  try {
    runCryptoSelfCheck();
    return "ok";
  } catch (error) {
    return String(error);
  }
})();

export default function DiagnosticsScreen() {
  const error = useSyncExternalStore(evoluError.subscribe, evoluError.get);
  return (
    <SafeAreaView style={styles.screen} edges={["bottom"]}>
      <Text testID="crypto">Crypto: {selfCheckResult}</Text>
      {error !== null && <Text testID="error">Evolu: {error.type}</Text>}
      <Suspense fallback={<Text>Opening database</Text>}>
        <Database />
      </Suspense>
    </SafeAreaView>
  );
}

function Database() {
  return (
    <EvoluContext value={use(evoluPromise)}>
      <Notes />
      <Owner />
    </EvoluContext>
  );
}

function Notes() {
  const evolu = useEvolu();
  const notes = useQuery(allNotes);
  const status = useOwnerSyncStatus(syncState);
  const [draft, setDraft] = useState("");

  const addNote = () => {
    const text = NonEmptyTrimmedString100.fromUnknown(draft.trim());
    if (!text.ok) return;
    evolu.insert("note", { text: text.value });
    setDraft("");
  };

  return (
    <>
      <Text testID="sync">Sync: {status.type}</Text>
      <TextInput
        testID="draft"
        style={styles.input}
        placeholder="Note"
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={addNote}
      />
      <Button testID="add" title="Add note" onPress={addNote} />
      <View style={styles.list}>
        <FlashList
          data={notes}
          keyExtractor={(note) => note.id}
          renderItem={({ item }) => <Text testID="note">{item.text}</Text>}
        />
      </View>
    </>
  );
}

function Owner() {
  const { appOwner } = useEvolu();
  const [draft, setDraft] = useState("");

  const restore = () => {
    const mnemonic = Mnemonic.fromUnknown(draft.trim());
    if (!mnemonic.ok) return;
    writeOwnerMnemonic(mnemonic.value);
    void reloadAppAsync();
  };

  return (
    <>
      <Text testID="mnemonic" selectable>
        {appOwner.mnemonic}
      </Text>
      <TextInput
        testID="restore-draft"
        style={styles.input}
        placeholder="Recovery phrase of another device"
        autoCapitalize="none"
        autoCorrect={false}
        value={draft}
        onChangeText={setDraft}
      />
      <Button testID="restore" title="Use this phrase" onPress={restore} />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: 12, padding: 16 },
  input: { borderWidth: 1, borderColor: "gray", padding: 8 },
  list: { flex: 1 },
});
