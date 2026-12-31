import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model } from "@/model";
import { useDetailBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { ErrorLine, InfoRow, Intro } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { useColours, useRoom } from "@/ui/theme";
import { Tile } from "@/ui/Tile";
import { useNoScreenshots } from "../parts/noScreenshots";
import { useIsAway } from "./useIsAway";
import { useScreenReader } from "./useScreenReader";

function Word({ number, word }: { readonly number: number; readonly word: string }) {
  const isAway = useIsAway();
  const colours = useColours();
  return (
    <View role="listitem" accessible aria-label={isAway ? `${number}` : `${number}, ${word}`} style={styles.word}>
      <Text variant="meta" colour="ink2" style={styles.number}>
        {number}
      </Text>
      {isAway ? (
        <View style={[styles.covered, { backgroundColor: colours.raised }]} />
      ) : (
        <Text variant="offerTitle" strong>
          {word}
        </Text>
      )}
    </View>
  );
}

/** Numbered down the columns, as people write a list. A phone that reads aloud goes along the rows, so it gets one. */
function Words({ words }: { readonly words: readonly string[] }) {
  const { isNarrow } = useRoom();
  const isReadAloud = useScreenReader();
  useNoScreenshots("phrase");
  const half = words.length / 2;
  const columns = isNarrow || isReadAloud ? [words] : [words.slice(0, half), words.slice(half)];
  return (
    <Tile style={styles.words}>
      {columns.map((column, index) => (
        <View key={index} role="list" style={styles.column}>
          {column.map((word, row) => {
            const number = index * half + row + 1;
            return <Word key={number} number={number} word={word} />;
          })}
        </View>
      ))}
    </Tile>
  );
}

export function PhraseScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const goBack = useDetailBack("/account");
  const [words, setWords] = useState<readonly string[] | null>(null);
  const [isUnreadable, setIsUnreadable] = useState(false);
  const show = async () => {
    const outcome = await model.account.readPhrase();
    setIsUnreadable(!outcome.ok);
    if (outcome.ok) setWords(outcome.value);
  };
  return (
    <Screen
      header={<BackHeader title={t("account.recovery.title")} onBack={goBack} />}
      footer={
        words ? (
          <Button label={t("account.recovery.wroteDown")} onPress={() => router.push("/account/phrase/confirm")} />
        ) : (
          <Button label={t("account.recovery.showWords")} onPress={() => void show()} />
        )
      }
    >
      <Intro level={2} title={t("account.recovery.introTitle")}>{t("account.recovery.introBody")}</Intro>
      {words && <Words words={words} />}
      {isUnreadable && <ErrorLine>{t("everywhere.errors.unexpected")}</ErrorLine>}
      {words && <InfoRow icon="edit">{t("account.recovery.listHelper")}</InfoRow>}
      <InfoRow icon="camera">{t("account.recovery.screenshotNote")}</InfoRow>
    </Screen>
  );
}

const styles = StyleSheet.create({
  words: { flexDirection: "row", paddingVertical: 8, paddingHorizontal: 14, marginBottom: 4 },
  column: { flex: 1 },
  word: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 43 },
  number: { width: 22, textAlign: "right" },
  covered: { width: 72, height: 12, borderRadius: 6 },
});
