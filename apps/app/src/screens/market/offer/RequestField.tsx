import { useI18n } from "@/i18n";
import { Field } from "@/ui/Field";

/** A few lines of text. Ctrl or Cmd with Enter sends them. */
export function RequestField({
  value,
  onChange,
  onSend,
  invalid,
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onSend: () => void;
  readonly invalid: boolean;
}) {
  const { t } = useI18n();
  return (
    <Field
      label={t("offerDetail.footer.requestPlaceholder")}
      value={value}
      onChange={onChange}
      invalid={invalid}
      multiline
      numberOfLines={4}
      autoFocus
      onKeyPress={({ nativeEvent }) => {
        const { key, ctrlKey, metaKey } = nativeEvent as { key: string; ctrlKey?: boolean; metaKey?: boolean };
        if (key === "Enter" && (ctrlKey === true || metaKey === true)) onSend();
      }}
    />
  );
}
