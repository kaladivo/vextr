import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { I18nProvider, type LanguageSetting } from "@/i18n";
import { ChipStrip, IconChip, TextTabs } from "@/ui/Chip";
import { Screen } from "@/ui/Screen";
import { type Mode, ThemeProvider, useMode } from "@/ui/theme";
import { useRouter } from "expo-router";
import { ArtPart } from "./ArtPart";
import { ChatPart } from "./ChatPart";
import { ControlsPart } from "./ControlsPart";
import { FoundationPart } from "./FoundationPart";
import { FramePart } from "./FramePart";
import { ModelPart } from "./ModelPart";
import { MotionPart } from "./MotionPart";
import { OffersPart } from "./OffersPart";
import { PeoplePart } from "./PeoplePart";
import { RowsPart } from "./RowsPart";

const parts = {
  foundation: FoundationPart,
  people: PeoplePart,
  art: ArtPart,
  controls: ControlsPart,
  rows: RowsPart,
  offers: OffersPart,
  chat: ChatPart,
  frame: FramePart,
  motion: MotionPart,
  model: ModelPart,
} as const satisfies Record<string, () => ReactNode>;

export type PartName = keyof typeof parts;

const names = Object.keys(parts) as PartName[];

export default function Gallery({
  part = "foundation",
  mode,
  language = "en",
}: {
  readonly part?: PartName;
  readonly mode?: Mode;
  readonly language?: LanguageSetting;
}) {
  const system = useMode();
  const router = useRouter();
  const Part = parts[part];
  const next = mode ?? system;
  return (
    <I18nProvider language={language}>
      <ThemeProvider mode={next}>
        <Screen
          contentStyle={styles.content}
          header={
            <ChipStrip>
              <IconChip
                icon="half"
                label="Change light and dark"
                chosen={next === "dark"}
                onPress={() => router.setParams({ mode: next === "dark" ? "light" : "dark" })}
              />
              <View style={styles.tabs}>
                <TextTabs
                  tabs={names.map((name) => ({ name, label: name }))}
                  chosen={part}
                  onChoose={(name) => router.setParams({ part: name })}
                />
              </View>
            </ChipStrip>
          }
        >
          <Part />
        </Screen>
      </ThemeProvider>
    </I18nProvider>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 60 },
  tabs: { minWidth: 900 },
});
