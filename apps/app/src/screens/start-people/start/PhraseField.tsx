import { getStringAsync } from "expo-clipboard";
import { useRef, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text as NativeText,
  TextInput,
  type TextInputInstance,
  View,
} from "react-native";
import { useI18n } from "@/i18n";
import { Button } from "@/ui/Button";
import { Text, useTypeStyle } from "@/ui/Text";
import { radius, useColours } from "@/ui/theme";
import { useInputColours } from "@/ui/useInputColours";
import { secretInput } from "../parts/secretInput";

/** Cuts the text around the first place of a word. */
const around = (text: string, word: string) => {
  const start = text.toLowerCase().search(new RegExp(`(?<!\\S)${word.replace(/[^\p{L}\p{N}]/gu, "\\$&")}(?!\\S)`, "u"));
  return start < 0 ? null : [text.slice(0, start), text.slice(start, start + word.length)];
};

/** A box for the 12 words. They never reach the dictionary of a keyboard. */
export function PhraseField({
  value,
  onChange,
  invalid,
  unknownWord,
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly invalid: boolean;
  /** Underlined in the text. */
  readonly unknownWord: string | null;
}) {
  const { t } = useI18n();
  const colours = useColours();
  const inputColours = useInputColours();
  const typeStyle = useTypeStyle("offerTitle");
  const [focused, setFocused] = useState(false);
  const input = useRef<TextInputInstance>(null);
  const textStyle = [styles.input, typeStyle, { lineHeight: Number(typeStyle.fontSize) * 1.6 }];
  const count = value.match(/\p{L}+/gu)?.length ?? 0;
  const marked = unknownWord === null ? null : around(value, unknownWord);
  const outline = invalid ? colours.bad : focused ? colours.ink : colours.tile;

  const paste = async () => onChange((await getStringAsync().catch(() => "")).trim() || value);

  return (
    <Pressable
      accessible={false}
      tabIndex={-1}
      onPress={() => input.current?.focus()}
      style={[styles.box, { backgroundColor: colours.tile, borderColor: outline }]}
    >
      <Text variant="meta" colour="ink2">
        {t("start.restore.label")}
      </Text>
      <View style={styles.text}>
        {marked && (
          <NativeText aria-hidden maxFontSizeMultiplier={2} style={[textStyle, styles.marks]}>
            {marked[0]}
            <NativeText style={[styles.unknown, { textDecorationColor: colours.bad }]}>{marked[1]}</NativeText>
          </NativeText>
        )}
        <TextInput
          ref={input}
          value={value}
          onChangeText={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          multiline
          aria-label={t("start.restore.label")}
          aria-invalid={invalid}
          placeholder={t("start.restore.placeholder")}
          {...secretInput}
          {...inputColours}
          maxFontSizeMultiplier={2}
          style={[textStyle, styles.field, { color: colours.ink }]}
        />
      </View>
      <View style={styles.buttons}>
        <Text variant="meta" colour="ink2" role="status" style={styles.count}>
          {t("start.restore.wordCount", { count })}
        </Text>
        {value !== "" && <Button small kind="raised" label={t("common.actions.clear")} onPress={() => onChange("")} />}
        <Button small kind="raised" label={t("start.restore.paste")} onPress={paste} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.card, borderWidth: 2, paddingTop: 12, paddingBottom: 8, paddingHorizontal: 12, gap: 4 },
  text: { minHeight: 116 },
  input: { padding: 0, margin: 0 },
  field: {
    flexGrow: 1,
    minHeight: 116,
    textAlignVertical: "top",
    ...Platform.select({ web: { outlineStyle: "none", resize: "none" } as object }),
  },
  marks: { position: "absolute", inset: 0, color: "transparent" },
  unknown: { textDecorationLine: "underline", textDecorationStyle: "solid" },
  buttons: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 8 },
  count: { marginRight: "auto" },
});
