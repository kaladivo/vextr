import type { RefObject } from "react";
import { Platform, StyleSheet, TextInput, type TextInputInstance, View } from "react-native";
import { useI18n } from "@/i18n";
import { IconButton } from "../IconButton";
import { useTypeStyle } from "../Text";
import { space, useColours, useTextScale } from "../theme";
import { scalesItself } from "../theme/textScale";
import { type } from "../theme/type";
import { TARGET } from "../Touch";
import { useInputColours } from "../useInputColours";
import { usesMouse } from "../usesMouse";

const MAX_LINES = 5;
const PADDING = 13;

/** The bottom of an open chat. The screen adds the space of the home indicator or the keyboard. */
export function Composer({
  value,
  onChange,
  onSend,
  onPhoto,
  onFocusChange,
  placeholder,
  sendLabel,
  canSend = value.trim() !== "",
  maxLength,
  fieldRef,
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onSend: () => void;
  /** Without it there is no camera button, as in a first request. */
  readonly onPhoto?: () => void;
  readonly onFocusChange?: (focused: boolean) => void;
  readonly placeholder?: string;
  readonly sendLabel?: string;
  /** A photo can go out without words. */
  readonly canSend?: boolean;
  readonly maxLength?: number;
  readonly fieldRef?: RefObject<TextInputInstance | null>;
}) {
  const { t } = useI18n();
  const colours = useColours();
  const inputColours = useInputColours();
  const typeStyle = useTypeStyle("large");
  const line = typeStyle.lineHeight ?? type.large.line;
  const textScale = Math.min(useTextScale(), type.large.cap);
  // An empty field of iOS can stay too low for large letters.
  const lowest = Math.max(48, TARGET, line * (scalesItself ? textScale : 1) + PADDING * 2);
  const label = placeholder ?? t("chats.chat.composerPlaceholder");
  return (
    <View style={styles.composer}>
      {onPhoto && <IconButton icon="camera" label={t("common.a11y.attachPhoto")} onPress={onPhoto} />}
      <TextInput
        ref={fieldRef}
        multiline
        maxLength={maxLength}
        value={value}
        onChangeText={onChange}
        onFocus={() => onFocusChange?.(true)}
        onBlur={() => onFocusChange?.(false)}
        aria-label={label}
        placeholder={label}
        {...inputColours}
        maxFontSizeMultiplier={type.large.cap}
        {...(Platform.OS === "web" && { rows: 1 })}
        {...(usesMouse && {
          // Enter sends, Shift and Enter make a new line. A touch keyboard has only one of them.
          onKeyPress: (press) => {
            const key: unknown = press.nativeEvent;
            if (!(key instanceof KeyboardEvent) || key.key !== "Enter" || key.shiftKey || key.isComposing) return;
            press.preventDefault();
            if (canSend) onSend();
          },
        })}
        style={[
          styles.field,
          typeStyle,
          { color: colours.ink, backgroundColor: colours.tile, minHeight: lowest, maxHeight: line * MAX_LINES + PADDING * 2 },
          webField,
        ]}
      />
      <IconButton icon="send" label={sendLabel ?? t("common.a11y.sendMessage")} onPress={onSend} disabled={!canSend} />
    </View>
  );
}

// The field grows with its text, which native fields do by themselves.
const webField = Platform.select({ web: { fieldSizing: "content", outlineStyle: "none", resize: "none" } as object });

const styles = StyleSheet.create({
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 4, padding: 8, paddingTop: space.seam },
  field: {
    flex: 1,
    minWidth: 0,
    borderRadius: 24,
    paddingTop: PADDING,
    paddingBottom: PADDING,
    paddingHorizontal: 18,
  },
});
