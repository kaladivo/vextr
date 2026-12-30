import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Icon, type IconName } from "./Icon";
import { Joined } from "./Joined";
import { ClubPicture, Initials, type PhotoSource } from "./Photo";
import { Row } from "./Row";
import { Text } from "./Text";
import { useColours, useTextScale } from "./theme";
import { Tile } from "./Tile";

export type Fact = {
  readonly icon: IconName;
  readonly label: string;
  readonly value: string;
  /** Quiet second line, for example "Within 5 km". */
  readonly note?: string;
};

/** Two columns, one when the text is large. */
export function FactTiles({ facts }: { readonly facts: readonly Fact[] }) {
  const colours = useColours();
  const minWidth = 10.5 * 15 * useTextScale();
  return (
    <View style={styles.facts}>
      {facts.map(({ icon, label, value, note }) => (
        <View key={label} style={[styles.fact, { flexBasis: minWidth, backgroundColor: colours.tile }]}>
          <Icon name={icon} size={18} colour="ink2" />
          <View style={styles.grow}>
            <Text variant="meta" colour="ink2">
              {label}
            </Text>
            <Text strong>{value}</Text>
            {note !== undefined && (
              <Text variant="meta" strong colour="ink2">
                {note}
              </Text>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

/** What a bitcoin offer costs, line by line, with a note about the age of the rate. */
export function PriceBreakdown({
  lines,
  note,
}: {
  readonly lines: ReadonlyArray<{ readonly label: string; readonly value: string }>;
  readonly note: string;
}) {
  return (
    <Tile style={styles.breakdown}>
      {lines.map(({ label, value }) => (
        <View key={label} style={styles.pair}>
          <Text colour="ink2">{label}</Text>
          <Text strong>{value}</Text>
        </View>
      ))}
      <Text variant="meta" colour="ink2" style={styles.breakdownNote}>
        {note}
      </Text>
    </Tile>
  );
}

export type ConnectionLine = {
  readonly key: string;
  readonly text: string;
  /** Whose name or club it is. Without one, a plain icon stands there. */
  readonly name?: string;
  readonly club?: PhotoSource | null;
  /** Instead of all of these, when the picture loads itself. */
  readonly picture?: ReactNode;
  /** "Ask Eva about them", or the warning about a club. */
  readonly note?: string;
  /** Opens the sheet to call or write to them. */
  readonly onAsk?: () => void;
};

/** One row for each connection. Always followed by the line that nobody vouches for the person. */
export function ConnectionRows({ connections }: { readonly connections: readonly ConnectionLine[] }) {
  const colours = useColours();
  return (
    <Joined>
      {connections.map(({ key, text, name, club, picture, note, onAsk }) => (
        <Row
          key={key}
          onPress={onAsk}
          aria-label={[text, note].filter(Boolean).join(", ")}
          leading={
            picture ??
            (name === undefined ? (
              <View style={[styles.plain, { backgroundColor: colours.raised }]}>
                <Icon name="people" size={20} colour="ink2" />
              </View>
            ) : club === undefined ? (
              <Initials name={name} size={40} />
            ) : (
              <ClubPicture name={name} source={club} size={40} />
            ))
          }
          {...(onAsk && { trailing: <Icon name="message" size={20} colour="ink2" /> })}
        >
          <Text strong>{text}</Text>
          {note !== undefined && (
            <Text variant="meta" strong={onAsk !== undefined} colour={onAsk ? "ink" : "ink2"}>
              {note}
            </Text>
          )}
        </Row>
      ))}
    </Joined>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  fact: { flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: "row", gap: 10, padding: 12, borderRadius: 16 },
  breakdown: { paddingTop: 6, paddingBottom: 12 },
  pair: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: 12,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  breakdownNote: { paddingTop: 4, paddingHorizontal: 16 },
  plain: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
