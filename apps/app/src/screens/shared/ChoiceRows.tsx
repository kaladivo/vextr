import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Icon, type IconName } from "@/ui/Icon";
import { Joined } from "@/ui/Joined";
import { RadioRow, Row, RowText } from "@/ui/Row";
import { Text } from "@/ui/Text";

export type Choice<Value> = { readonly value: Value; readonly label: string };

/** A row that shows one answer. A tap opens the other answers below it. */
export function ChoiceRows<Value extends string | number | null>({
  icon,
  label,
  caption,
  value,
  choices,
  chosen,
  onChoose,
  disabled = false,
}: {
  readonly icon?: IconName;
  readonly label: string;
  /** Above the label, for a choice that stands between fields. */
  readonly caption?: string;
  /** At the end of the row, when the label does not say the answer itself. */
  readonly value?: string;
  readonly choices: ReadonlyArray<Choice<Value>>;
  readonly chosen: Value;
  readonly onChoose: (value: Value) => void;
  readonly disabled?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const isShown = isOpen && !disabled;
  return (
    <Joined>
      <Row
        compact={caption === undefined}
        disabled={disabled}
        onPress={() => setIsOpen(!isOpen)}
        aria-expanded={isShown}
        aria-label={[caption, label, value].filter(Boolean).join(", ")}
        leading={icon && <Icon name={icon} size={20} colour="ink2" />}
        trailing={
          <>
            {value !== undefined && <Text colour="ink2">{value}</Text>}
            <View style={isShown ? styles.open : styles.shut}>
              <Icon name="next" size={18} colour="ink2" />
            </View>
          </>
        }
      >
        {caption === undefined ? <Text strong>{label}</Text> : <RowText label={caption} title={label} />}
      </Row>
      {isShown &&
        choices.map((choice) => (
          <RadioRow
            key={String(choice.value)}
            title={choice.label}
            chosen={choice.value === chosen}
            onChoose={() => {
              onChoose(choice.value);
              setIsOpen(false);
            }}
          />
        ))}
    </Joined>
  );
}

const styles = StyleSheet.create({
  shut: { transform: [{ rotate: "0deg" }] },
  open: { transform: [{ rotate: "90deg" }] },
});
