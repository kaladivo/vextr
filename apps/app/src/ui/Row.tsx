import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Icon, type IconName } from "./Icon";
import { useCorners } from "./Joined";
import { Text } from "./Text";
import { radius, useColours, useTextScale } from "./theme";
import { Checkbox, Radio, Switch } from "./Toggle";
import { Touch, type TouchProps } from "./Touch";

type RowProps = Pick<
  TouchProps,
  "aria-checked" | "aria-expanded" | "aria-label" | "disabled" | "href" | "id" | "onLongPress" | "onPress" | "role" | "testID"
> & {
  readonly leading?: ReactNode;
  readonly children: ReactNode;
  /** Drops to its own line when the text needs the room. */
  readonly trailing?: ReactNode;
  /** `tile` is a row of a Joined group. `none` stands on a tile or on the page. */
  readonly background?: "tile" | "none";
  /** 52 instead of 60 high. */
  readonly compact?: boolean;
  /** Open next to the list on a wide screen. */
  readonly selected?: boolean | undefined;
};

/** The base of every row. With onPress the whole row is the target. */
export function Row({
  leading,
  children,
  trailing,
  background = "tile",
  compact = false,
  selected = false,
  onPress,
  onLongPress,
  ...rest
}: RowProps) {
  const colours = useColours();
  const corners = useCorners();
  const textScale = useTextScale();
  const style = [
    styles.row,
    compact ? styles.compact : styles.normal,
    background === "tile" ? corners : { borderRadius: radius.card },
  ];
  const colour = selected ? "soft" : background;
  const content = (
    <>
      {leading}
      <View style={[styles.text, { flexBasis: (compact ? 88 : 100) * textScale }]}>{children}</View>
      {trailing !== undefined && <View style={styles.trailing}>{trailing}</View>}
    </>
  );
  return onPress ? (
    <Touch
      {...rest}
      {...(selected && { "aria-selected": true })}
      onPress={onPress}
      onLongPress={onLongPress}
      dimmed={rest.disabled === true}
      background={colour}
      style={style}
    >
      {content}
    </Touch>
  ) : (
    <View style={[style, colour !== "none" && { backgroundColor: colours[colour] }]}>{content}</View>
  );
}

export const arrow = <Icon name="next" size={18} colour="ink2" />;

/** Two lines of text, the usual content of a row. */
export function RowText({
  title,
  note,
  label,
  large = true,
  selected = false,
}: {
  readonly title: string;
  /** Under the title. */
  readonly note?: string | undefined;
  /** Above the title, for a value that has a name. */
  readonly label?: string | undefined;
  readonly large?: boolean;
  /** On the soft background of a selected row. */
  readonly selected?: boolean | undefined;
}) {
  const ink2 = selected ? "onsoft2" : "ink2";
  return (
    <>
      {label !== undefined && (
        <Text variant="meta" colour={ink2}>
          {label}
        </Text>
      )}
      <Text variant={large ? "large" : "body"} strong colour={selected ? "onsoft" : "ink"}>
        {title}
      </Text>
      {note !== undefined && (
        <Text variant="meta" colour={ink2}>
          {note}
        </Text>
      )}
    </>
  );
}

/** Icon, label, value and arrow. */
export function SettingsRow({
  icon,
  label,
  value,
  onPress,
  href,
  danger = false,
  busy = false,
  selected,
}: {
  readonly icon: IconName;
  readonly label: string;
  /** Text, or a small status with its own colour. */
  readonly value?: ReactNode;
  readonly onPress?: () => void;
  readonly href?: string;
  readonly danger?: boolean;
  /** Greyed out, for example without a place to measure a distance from. */
  readonly busy?: boolean;
  /** With a value the page opens next to this list, so there is no arrow. */
  readonly selected?: boolean | undefined;
}) {
  const ink2 = selected ? "onsoft2" : "ink2";
  return (
    <Row
      compact
      onPress={onPress}
      href={href}
      disabled={busy}
      selected={selected}
      leading={<Icon name={icon} size={20} colour={ink2} />}
      trailing={
        <>
          {typeof value === "string" ? <Text colour={ink2}>{value}</Text> : value}
          {onPress && selected === undefined && arrow}
        </>
      }
    >
      <Text strong colour={danger ? "bad" : selected ? "onsoft" : "ink"}>
        {label}
      </Text>
    </Row>
  );
}

type ToggleRowProps = {
  readonly title: string;
  readonly label?: string;
  readonly note?: string;
  readonly on: boolean;
  readonly onChange: (on: boolean) => void;
  readonly leading?: ReactNode;
  /** Before the control, for example a small photo. */
  readonly extra?: ReactNode;
  readonly background?: "tile" | "none";
  readonly disabled?: boolean;
  /** When the title alone is not enough, for example "Include Eva". */
  readonly spokenLabel?: string;
};

export function SwitchRow({ on, onChange, extra, title, label, note, spokenLabel, ...rest }: ToggleRowProps) {
  return (
    <Row
      {...rest}
      role="switch"
      aria-checked={on}
      aria-label={spokenLabel ?? [title, note].filter(Boolean).join(", ")}
      onPress={() => onChange(!on)}
      trailing={
        <>
          {extra}
          <Switch on={on} />
        </>
      }
    >
      <RowText title={title} label={label} note={note} />
    </Row>
  );
}

export function CheckboxRow({ on, onChange, extra, title, label, note, spokenLabel, ...rest }: ToggleRowProps) {
  return (
    <Row
      {...rest}
      role="checkbox"
      aria-checked={on}
      aria-label={spokenLabel ?? [title, note].filter(Boolean).join(", ")}
      onPress={() => onChange(!on)}
      trailing={
        <>
          {extra}
          <Checkbox on={on} />
        </>
      }
    >
      <RowText title={title} label={label} note={note} large={false} />
    </Row>
  );
}

/** One of a few answers in a sheet, such as a country or a language. */
export function RadioRow({
  title,
  note,
  chosen,
  onChoose,
}: {
  readonly title: string;
  readonly note?: string;
  readonly chosen: boolean;
  readonly onChoose: () => void;
}) {
  return (
    <Row role="radio" aria-checked={chosen} aria-label={title} onPress={onChoose} trailing={<Radio on={chosen} />}>
      <RowText title={title} note={note} />
    </Row>
  );
}

/** A big answer with an explanation. The chosen one is soft. */
export function ChoiceCard({
  title,
  note,
  chosen,
  onChoose,
}: {
  readonly title: string;
  readonly note: string;
  readonly chosen: boolean;
  readonly onChoose: () => void;
}) {
  return (
    <Touch
      role="radio"
      aria-checked={chosen}
      onPress={onChoose}
      aria-label={`${title}, ${note}`}
      background={chosen ? "soft" : "tile"}
      style={styles.choice}
    >
      <View style={styles.choiceText}>
        <Text variant="large" strong colour={chosen ? "onsoft" : "ink"}>
          {title}
        </Text>
        <Text variant="meta" colour={chosen ? "onsoft2" : "ink2"}>
          {note}
        </Text>
      </View>
      <Radio on={chosen} />
    </Touch>
  );
}

/** One line of the new offer that is already answered. A tap opens it again. */
export function AnswerRow({
  label,
  value,
  note,
  spokenLabel,
  onPress,
}: {
  /** Without it the value stands alone, for example "Selling bitcoin". */
  readonly label?: string;
  readonly value: string;
  readonly note?: string | undefined;
  /** For example "Edit price". */
  readonly spokenLabel: string;
  readonly onPress: () => void;
}) {
  const labelWidth = 84 * useTextScale();
  return (
    <Row
      compact
      background="none"
      onPress={onPress}
      aria-label={[label, value, note, spokenLabel].filter(Boolean).join(", ")}
      trailing={<Icon name="edit" size={18} colour="ink2" />}
    >
      <View style={styles.answer}>
        {label !== undefined && (
          <View style={{ minWidth: labelWidth }}>
            <Text colour="ink2">{label}</Text>
          </View>
        )}
        <View style={styles.answerValue}>
          <Text strong>{value}</Text>
          {note !== undefined && (
            <Text variant="meta" colour="ink2">
              {note}
            </Text>
          )}
        </View>
      </View>
    </Row>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    alignContent: "center",
    gap: 12,
    paddingLeft: 14,
    paddingRight: 16,
  },
  normal: { minHeight: 60, paddingVertical: 10 },
  compact: { minHeight: 52, paddingVertical: 6, paddingRight: 14 },
  text: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  trailing: { flexDirection: "row", alignItems: "center", gap: 8, marginLeft: "auto", maxWidth: "100%" },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  choiceText: { flex: 1 },
  answer: { flexDirection: "row", flexWrap: "wrap", columnGap: 12 },
  answerValue: { flexGrow: 1, flexShrink: 1, flexBasis: 100 },
});
