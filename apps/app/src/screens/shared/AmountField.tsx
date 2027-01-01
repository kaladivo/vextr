import { type RefObject, useState } from "react";
import type { TextInputInstance } from "react-native";
import { useI18n } from "@/i18n";
import { Field } from "@/ui/Field";

const NBSP = "\u00a0";

const plain = (text: string) => text.replace(/\s/g, "");

/** "15000" as "15 000". What cannot be an amount stays as it was typed, so that the error makes sense. */
const groupDigits = (typed: string) => {
  const text = plain(typed);
  if (!/^\d+([.,]\d*)?$/.test(text)) return typed;
  const [whole = "", ...decimals] = text.split(/(?=[.,])/);
  return whole.replace(/\B(?=(\d{3})+$)/g, NBSP) + decimals.join("");
};

type Props = {
  readonly label: string;
  /** Without spaces between the digits. */
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly placeholder?: string;
  readonly invalid?: boolean;
  readonly autoFocus?: boolean;
  readonly ref?: RefObject<TextInputInstance | null>;
  /** Where the keyboard goes on. Without it the keyboard closes. */
  readonly next?: RefObject<TextInputInstance | null>;
  /** Without `next`. */
  readonly onEnter?: (() => void) | undefined;
};

/** A field for money. It groups the digits, but not while the middle of a number is edited, or the caret would jump. */
export function AmountField({ value, onChange, next, onEnter, placeholder = "", ...rest }: Props) {
  const { t } = useI18n();
  const [typed, setTyped] = useState(() => groupDigits(value));
  return (
    <Field
      {...rest}
      placeholder={groupDigits(placeholder)}
      enterKeyHint={next ? "next" : "done"}
      inputAccessoryViewButtonLabel={t(next ? "common.actions.continue" : "common.actions.done")}
      submitBehavior={next || onEnter ? "submit" : "blurAndSubmit"}
      onSubmitEditing={() => (next ? next.current?.focus() : onEnter?.())}
      value={plain(typed) === plain(value) ? typed : groupDigits(value)}
      inputMode="decimal"
      autoComplete="off"
      onChange={(text) => {
        const isAtEnd = plain(text).startsWith(plain(value)) || plain(value).startsWith(plain(text));
        setTyped(isAtEnd ? groupDigits(text) : text);
        onChange(plain(text));
      }}
      onBlur={() => setTyped(groupDigits(value))}
    />
  );
}
