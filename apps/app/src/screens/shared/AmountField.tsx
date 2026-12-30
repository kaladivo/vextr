import { Field } from "@/ui/Field";

const NBSP = "\u00a0";

/** "15000" as "15 000". What cannot be an amount stays as it was typed, so that the error makes sense. */
export const groupDigits = (typed: string) => {
  const text = typed.replace(/\s/g, "");
  if (!/^\d+([.,]\d*)?$/.test(text)) return typed;
  const [whole = "", ...decimals] = text.split(/(?=[.,])/);
  return whole.replace(/\B(?=(\d{3})+$)/g, NBSP) + decimals.join("");
};

type Props = {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly placeholder?: string;
  readonly invalid?: boolean;
  readonly autoFocus?: boolean;
};

/** A field for money. It groups the digits, but not while the middle of a number is edited, or the caret would jump. */
export function AmountField({ value, onChange, ...rest }: Props) {
  const plain = (text: string) => text.replace(/\s/g, "");
  return (
    <Field
      {...rest}
      value={value}
      inputMode="decimal"
      autoComplete="off"
      onChange={(next) => {
        const isAtEnd = plain(next).startsWith(plain(value)) || plain(value).startsWith(plain(next));
        onChange(isAtEnd ? groupDigits(next) : next);
      }}
      onBlur={() => onChange(groupDigits(value))}
    />
  );
}
