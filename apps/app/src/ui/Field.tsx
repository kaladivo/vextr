import { type ReactNode, type RefObject, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  View,
} from "react-native";
import { Icon } from "./Icon";
import { IconButton } from "./IconButton";
import { useCorners } from "./Joined";
import { Text, useTypeStyle } from "./Text";
import { useInView } from "./scroll";
import { radius, useColours } from "./theme";
import { type } from "./theme/type";
import { useInputColours } from "./useInputColours";

type InputProps = Omit<
  TextInputProps,
  "style" | "value" | "onChange" | "onChangeText" | "placeholderTextColor" | "accessibilityLabel" | "numberOfLines"
>;

type FieldProps = InputProps & {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** Red outline. The reason goes below in an ErrorLine. */
  readonly invalid?: boolean;
  /** The height while it is empty. It grows with the text. */
  readonly minLines?: number;
  /** After the text, for example a button that clears it. */
  readonly trailing?: ReactNode;
  readonly ref?: RefObject<TextInputInstance | null>;
};

/** Focus and error are an outline inside the box, so that nothing moves. */
function Outline({ focused, invalid }: { readonly focused: boolean; readonly invalid: boolean }) {
  const colours = useColours();
  const corners = useCorners();
  if (!focused && !invalid) return null;
  return (
    <View style={[styles.outline, { borderColor: colours[invalid ? "bad" : "ink"] }, corners]} pointerEvents="none" />
  );
}

const useInput = ({ onFocus, onBlur }: InputProps) => {
  const [focused, setFocused] = useState(false);
  const input: InputProps = {
    onFocus: (event) => {
      setFocused(true);
      onFocus?.(event);
    },
    onBlur: (event) => {
      setFocused(false);
      onBlur?.(event);
    },
  };
  return { focused, input };
};

/** A row of a Joined group with its label above the text. */
export function Field({
  label,
  value,
  onChange,
  invalid = false,
  minLines = 1,
  trailing,
  ref,
  ...rest
}: FieldProps) {
  const colours = useColours();
  const inputColours = useInputColours();
  const corners = useCorners();
  const { lineHeight, ...text } = useTypeStyle("large", value !== "" && !rest.multiline);
  const own = useRef<TextInputInstance>(null);
  const inputRef = ref ?? own;
  const { focused, input } = useInput(rest);
  const inView = useInView();
  return (
    <Pressable
      {...inView}
      accessible={false}
      tabIndex={-1}
      onPress={() => inputRef.current?.focus()}
      style={[styles.field, corners, { backgroundColor: colours.tile }]}
    >
      <View style={styles.text}>
        <Text variant="meta" colour="ink2">
          {label}
        </Text>
        <TextInput
          {...rest}
          {...input}
          ref={inputRef}
          value={value}
          onChangeText={onChange}
          aria-label={label}
          aria-invalid={invalid}
          maxFontSizeMultiplier={type.large.cap}
          {...inputColours}
          style={[
            styles.input,
            text,
            rest.multiline && [styles.lines, { lineHeight, minHeight: minLines * type.large.line }],
            { color: colours.ink },
          ]}
        />
      </View>
      {trailing}
      <Outline focused={focused} invalid={invalid} />
    </Pressable>
  );
}

/** A field without a visible label, on a tile. The label is for screen readers. */
export function TileField({ label, value, onChange, invalid = false, trailing, ref, textAlign, ...rest }: FieldProps) {
  const colours = useColours();
  const inputColours = useInputColours();
  const { lineHeight, ...text } = useTypeStyle("large");
  const { focused, input } = useInput(rest);
  return (
    <View style={[styles.tileField, { backgroundColor: colours.page }]}>
      <TextInput
        {...rest}
        {...input}
        ref={ref}
        value={value}
        onChangeText={onChange}
        aria-label={label}
        aria-invalid={invalid}
        maxFontSizeMultiplier={type.large.cap}
        {...inputColours}
        style={[
          styles.input,
          styles.tileInput,
          text,
          { textAlign },
          rest.multiline && { lineHeight },
          { color: colours.ink },
        ]}
      />
      {trailing}
      {(focused || invalid) && (
        <View
          pointerEvents="none"
          style={[styles.outline, { borderRadius: radius.small, borderColor: colours[invalid ? "bad" : "ink"] }]}
        />
      )}
    </View>
  );
}

export function SearchField({
  label,
  value,
  onChange,
  clearLabel,
  onKeyPress,
  ...rest
}: InputProps & {
  /** Shown as the placeholder and read by screen readers. */
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly clearLabel: string;
}) {
  const colours = useColours();
  const inputColours = useInputColours();
  const { lineHeight: _, ...text } = useTypeStyle("large");
  return (
    <View style={[styles.search, { backgroundColor: colours.tile }]}>
      <Icon name="search" size={20} colour="ink2" />
      <TextInput
        {...rest}
        onKeyPress={(event) => {
          onKeyPress?.(event);
          if (event.nativeEvent.key === "Escape" && value !== "") onChange("");
        }}
        value={value}
        onChangeText={onChange}
        aria-label={label}
        placeholder={label}
        inputMode="search"
        enterKeyHint="search"
        autoCorrect={false}
        maxFontSizeMultiplier={type.large.cap}
        {...inputColours}
        style={[styles.input, styles.searchInput, text, { color: colours.ink }]}
      />
      {value !== "" && (
        <IconButton icon="close" size={18} colour="ink2" label={clearLabel} onPress={() => onChange("")} />
      )}
    </View>
  );
}

const CODE_LENGTH = 6;

/** Six cells that are one text field for screen readers and for the code from a text message. */
export function CodeField({
  label,
  value,
  onChange,
  invalid = false,
  locked = false,
  autoFocus = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (digits: string) => void;
  readonly invalid?: boolean;
  /** While a new code is sent, or when it can no longer be used. It closes the keyboard. */
  readonly locked?: boolean;
  readonly autoFocus?: boolean;
}) {
  const colours = useColours();
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, CODE_LENGTH - 1);
  return (
    <View style={locked && styles.locked}>
      <View style={styles.cells} aria-hidden>
        {Array.from({ length: CODE_LENGTH }, (_, index) => {
          const isActive = focused && !locked && index === active;
          return (
            <View
              key={index}
              style={[
                styles.cell,
                { backgroundColor: colours.tile, borderColor: colours.tile },
                invalid && { borderColor: colours.bad },
                isActive && !invalid && { borderColor: colours.ink },
              ]}
            >
              <Text variant="price" style={styles.digit}>
                {value[index] ?? ""}
              </Text>
            </View>
          );
        })}
      </View>
      <TextInput
        value={value}
        onChangeText={(text) => {
          const digits = text.replace(/\D/g, "");
          // Typing after a wrong code starts a new one.
          onChange((invalid && digits.length > CODE_LENGTH ? digits.slice(CODE_LENGTH) : digits).slice(0, CODE_LENGTH));
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        aria-label={label}
        aria-invalid={invalid}
        editable={!locked}
        autoFocus={autoFocus}
        inputMode="numeric"
        autoComplete={Platform.OS === "android" ? "sms-otp" : "one-time-code"}
        textContentType="oneTimeCode"
        maxLength={invalid ? CODE_LENGTH + 1 : CODE_LENGTH}
        caretHidden
        style={[styles.codeInput, { color: colours.tile }]}
      />
    </View>
  );
}

const webInput = Platform.select({ web: { outlineStyle: "none", textOverflow: "ellipsis" } as object });

const webLines = Platform.select({ web: { fieldSizing: "content" } as object });

const styles = StyleSheet.create({
  field: {
    minHeight: 60,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  text: { flex: 1, minWidth: 0 },
  input: { padding: 0, margin: 0, minHeight: 22, ...webInput },
  lines: { textAlignVertical: "top", ...webLines },
  tileField: {
    minHeight: 48,
    borderRadius: radius.small,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 14,
    paddingRight: 4,
  },
  tileInput: { flex: 1, minWidth: 0, minHeight: 48, paddingVertical: 12 },
  outline: { position: "absolute", inset: 0, borderWidth: 2 },
  search: { minHeight: 48, borderRadius: 24, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 16 },
  searchInput: { flex: 1, minWidth: 0, minHeight: 48, paddingRight: 8 },
  cells: { flexDirection: "row", gap: 8 },
  cell: {
    flex: 1,
    minHeight: 60,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  digit: { fontSize: 22 },
  // At 0 neither fingers nor screen readers find it.
  codeInput: { position: "absolute", inset: 0, opacity: 0.02, fontSize: 22, ...webInput },
  locked: { opacity: 0.6 },
});
