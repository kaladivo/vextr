import { StyleSheet, View } from "react-native";
import { keepTogether } from "@/i18n";
import type { OfferType, Side } from "@/model/shared";
import { Icon, type IconName } from "./Icon";
import { useCorners } from "./Joined";
import type { Look } from "./people/look";
import { AvatarStack, HiddenAvatar } from "./people/HiddenPerson";
import { Photo, type PhotoSource } from "./Photo";
import { SideTag } from "./SideTag";
import { Text } from "./Text";
import { type Colour, radius, space, useColours, useTextScale } from "./theme";
import { Touch, type TouchProps } from "./Touch";

type WhoProps = {
  readonly look: Look;
  /** The closest connection in words. */
  readonly connection: string;
  /** "+2 more" */
  readonly more?: string | undefined;
  readonly side: Side;
  readonly type: OfferType;
  readonly sideLabel: string;
};

/** Who it is and what they do. The connection line has the full width when there is a second line for the tag. */
export function WhoRow({
  look,
  connection,
  more,
  side,
  type,
  sideLabel,
  size = 44,
  colours: [ink, quiet] = ["ink", "ink2"],
}: WhoProps & { readonly size?: number; readonly colours?: readonly [Colour, Colour] }) {
  const textScale = useTextScale();
  const tag = <SideTag side={side} type={type} label={sideLabel} />;
  const line = (
    <Text variant={size > 44 ? "large" : "body"} strong colour={ink} style={more === undefined && styles.connection}>
      {connection}
    </Text>
  );
  return (
    <View style={styles.who}>
      <HiddenAvatar look={look} size={size} />
      <View style={styles.grow}>
        {more === undefined ? (
          <View style={styles.side}>
            {line}
            {tag}
          </View>
        ) : (
          <>
            {line}
            <View style={styles.side}>
              <Text variant="meta" colour={quiet} style={[styles.more, { flexBasis: 80 * textScale }]}>
                {more}
              </Text>
              {tag}
            </View>
          </>
        )}
      </View>
    </View>
  );
}

export type OfferCardProps = WhoProps & {
  readonly price: string;
  /** "1% over market", only for bitcoin. */
  readonly rate?: string | undefined;
  /** Things and services. */
  readonly title?: string | undefined;
  /** The person's own words. Two lines are shown. */
  readonly text: string;
  readonly photo?: PhotoSource | null;
  /** "Brno · Cash" */
  readonly place: string;
  readonly age: string;
  /** Already talking, saved, yours, paused or ended. */
  readonly mark?: { readonly icon: IconName; readonly label: string } | undefined;
  /** The one that is open next to the list. */
  readonly selected?: boolean;
  /** Paused and ended offers. */
  readonly quiet?: boolean;
  /** `page` for a card that stands on a picture or on a tile. */
  readonly background?: "tile" | "page";
  readonly onPress?: () => void;
} & Pick<TouchProps, "href" | "onLongPress" | "accessibilityActions" | "onAccessibilityAction" | "testID">;

export function OfferCard({
  price,
  rate,
  title,
  text,
  photo,
  place,
  age,
  mark,
  selected = false,
  quiet = false,
  background = "tile",
  href,
  onPress,
  onLongPress,
  accessibilityActions,
  onAccessibilityAction,
  testID,
  ...who
}: OfferCardProps) {
  const colours = useColours();
  const corners = useCorners();
  const textScale = useTextScale();
  const ink = selected ? "onsoft" : quiet ? "ink2" : "ink";
  const ink2 = selected ? "onsoft2" : "ink2";
  const colour = selected ? "soft" : background;
  const style = [styles.card, corners];

  const content = (
    <>
      {mark && (
        <View style={styles.mark}>
          <Icon name={mark.icon} size={15} colour={ink2} />
          <Text variant="meta" strong colour={ink2}>
            {mark.label}
          </Text>
        </View>
      )}
      <WhoRow {...who} colours={[ink, ink2]} />
      <View style={styles.middle}>
        <View style={[styles.words, { flexBasis: 150 * textScale }]}>
          <Text variant="price" colour={ink}>
            {price}
          </Text>
          {rate !== undefined && (
            <Text variant="meta" strong colour={ink}>
              {rate}
            </Text>
          )}
          {title !== undefined && title !== "" && (
            <Text variant="offerTitle" colour={ink} style={styles.title}>
              {keepTogether(title)}
            </Text>
          )}
          {text !== "" && (
            <Text colour={ink} numberOfLines={2} style={styles.title}>
              {keepTogether(text)}
            </Text>
          )}
        </View>
        {photo && <Photo source={photo} style={styles.photo} />}
      </View>
      <View style={styles.foot}>
        <Text variant="meta" strong colour={ink} style={styles.grow}>
          {place}
        </Text>
        <Text variant="meta" colour={ink2}>
          {age}
        </Text>
      </View>
    </>
  );

  if (!onPress) return <View style={[style, { backgroundColor: colours[colour] }]}>{content}</View>;
  const spoken = [mark?.label, who.sideLabel, title, price, rate, who.connection, who.more, text, place, age];
  return (
    <Touch
      testID={testID}
      href={href}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
      aria-selected={selected}
      aria-label={spoken.filter(Boolean).join(", ")}
      background={colour}
      style={style}
    >
      {content}
    </Touch>
  );
}

/** A number that too many people saved, such as a taxi: "41 more through Taxi AAA". */
export function CollapsedCircle({
  looks,
  label,
  note,
  href,
  onPress,
}: {
  readonly looks: readonly Look[];
  readonly label: string;
  readonly note?: string;
  readonly href?: string;
  readonly onPress: () => void;
}) {
  const colours = useColours();
  return (
    <Touch href={href} onPress={onPress} aria-label={label} background="tile" style={styles.circle}>
      <AvatarStack background={colours.tile}>
        {looks.slice(0, 3).map((look, index) => (
          <HiddenAvatar key={index} look={look} size={34} />
        ))}
      </AvatarStack>
      <View style={styles.grow}>
        <Text strong>{label}</Text>
        {note !== undefined && (
          <Text variant="meta" colour="ink2">
            {note}
          </Text>
        )}
      </View>
      <Icon name="next" size={20} colour="ink2" />
    </Touch>
  );
}

/** Holds the place of a card while the first offers load. */
export function OfferCardPlaceholder() {
  const colours = useColours();
  const block = { backgroundColor: colours.raised };
  return (
    <View style={[styles.card, { borderRadius: radius.card, backgroundColor: colours.tile }]} aria-hidden>
      <View style={styles.who}>
        <View style={[styles.blockAvatar, block]} />
        <View style={[styles.block, block, { width: "46%" }]} />
      </View>
      <View style={[styles.block, block, { width: "62%", height: 20, marginTop: 14 }]} />
      <View style={[styles.block, block, { width: "84%", marginTop: 10 }]} />
      <View style={[styles.block, block, { width: "34%", marginTop: 14 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  who: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  connection: { flexShrink: 1 },
  more: { flexGrow: 1, flexShrink: 1 },
  side: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, minHeight: 28 },
  card: { padding: space.card },
  mark: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 },
  middle: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 12, marginTop: 10 },
  words: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  title: { marginTop: 2 },
  photo: { width: 104, height: 78, borderRadius: 14, marginTop: 2 },
  foot: { flexDirection: "row", gap: 12, marginTop: 8 },
  circle: {
    minHeight: 64,
    borderRadius: radius.card,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  block: { height: 12, borderRadius: 6 },
  blockAvatar: { width: 44, height: 44, borderRadius: 13 },
});
