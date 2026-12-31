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
import { PhraseForm } from "./PhraseForm";

/** Cuts the text around the first place of a word. */
const around = (text: string, word: string) => {
  const start = text.toLowerCase().search(new RegExp(`(?<!\\p{L})${word}(?!\\p{L})`, "u"));
  return start < 0 ? null : [text.slice(0, start), text.slice(start, start + word.length)];
};

/** Many lines have no type for passwords, so nothing else keeps the words out of the dictionary of a keyboard. */
const manyLines = {
  multiline: true,
  autoComplete: "off",
  spellCheck: false,
  importantForAutofill: "no",
  // Most keyboards of Android obey only this type.
  ...(Platform.OS === "android" && ({ keyboardType: "visible-password" } as const)),
} as const;

/** Password managers fill only one line with hidden letters. The words are easier to type and check when they show. */
export function PhraseField({
  value,
  onChange,
  onSubmit,
  invalid,
  unknownWord,
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onSubmit: () => void;
  readonly invalid: boolean;
  /** Underlined while the words show. */
  readonly unknownWord: string | null;
}) {
  const { t } = useI18n();
  const colours = useColours();
  const inputColours = useInputColours();
  const typeStyle = useTypeStyle("offerTitle");
  const [focused, setFocused] = useState(false);
  const [isShown, setIsShown] = useState(false);
  const input = useRef<TextInputInstance>(null);
  const textStyle = [styles.input, typeStyle, { lineHeight: Number(typeStyle.fontSize) * 1.6 }];
  const words = value.toLowerCase().match(/\p{L}+/gu) ?? [];
  const marked = unknownWord === null || !isShown ? null : around(value, unknownWord);
  const outline = invalid ? colours.bad : focused ? colours.ink : colours.tile;

  const paste = async () => onChange((await getStringAsync().catch(() => "")).trim());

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
      <PhraseForm words={words}>
        {marked && (
          <NativeText aria-hidden maxFontSizeMultiplier={2} style={[textStyle, styles.marks]}>
            {marked[0]}
            <NativeText style={[styles.unknown, { textDecorationColor: colours.bad }]}>{marked[1]}</NativeText>
          </NativeText>
        )}
        <TextInput
          ref={input}
          // An input of one line would join the words of two lines.
          value={isShown ? value : value.replace(/[\r\n]+/g, " ")}
          onChangeText={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoCapitalize="none"
          autoCorrect={false}
          {...(isShown
            ? manyLines
            : { secureTextEntry: true, autoComplete: "current-password", enterKeyHint: "go", onSubmitEditing: onSubmit })}
          key={isShown ? "shown" : "hidden"}
          aria-label={t("start.restore.label")}
          aria-invalid={invalid}
          placeholder={t("start.restore.placeholder")}
          {...inputColours}
          maxFontSizeMultiplier={2}
          style={[textStyle, isShown ? styles.lines : styles.line, { color: colours.ink }]}
        />
      </PhraseForm>
      <View style={styles.buttons}>
        <Text variant="meta" colour="ink2" role="status" style={styles.count}>
          {t("start.restore.wordCount", { count: words.length })}
        </Text>
        <Button
          small
          kind="raised"
          label={t(isShown ? "start.restore.hide" : "start.restore.show")}
          onPress={() => setIsShown(!isShown)}
        />
        {value === "" ? (
          <Button small kind="raised" label={t("start.restore.paste")} onPress={paste} />
        ) : (
          <Button small kind="raised" label={t("common.actions.clear")} onPress={() => onChange("")} />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.card, borderWidth: 2, paddingTop: 12, paddingBottom: 8, paddingHorizontal: 12, gap: 4 },
  input: { padding: 0, margin: 0 },
  line: { minHeight: 44, ...Platform.select({ web: { outlineStyle: "none" } as object }) },
  lines: {
    minHeight: 116,
    textAlignVertical: "top",
    ...Platform.select({ web: { outlineStyle: "none", resize: "none", fieldSizing: "content" } as object }),
  },
  marks: { position: "absolute", inset: 0, color: "transparent" },
  unknown: { textDecorationLine: "underline", textDecorationStyle: "solid" },
  buttons: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 8 },
  count: { marginRight: "auto" },
});
