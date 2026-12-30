import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { OfferType, Side } from "@/model/shared";
import { Icon } from "./Icon";
import { Text } from "./Text";
import { radius, useColours } from "./theme";

const icons = { bitcoin: "bitcoin", item: "item", service: "service" } as const;

const POINT_OUT = "M0 0H1.2a2.5 2.5 0 0 1 2 1L9.4 12.8a2.2 2.2 0 0 1 0 2.4L3.2 27a2.5 2.5 0 0 1-2 1H0z";
const CUT_IN = "M10 0H2.4A1.4 1.4 0 0 0 1.2 2.1L7 12.8a2.2 2.2 0 0 1 0 2.4L1.2 25.9A1.4 1.4 0 0 0 2.4 28H10z";

/** Giving points out on the right, wanting has the same point cut in on the left. Word, shape and tone all say it. */
export function SideTag({
  side,
  type,
  label,
}: {
  readonly side: Side;
  readonly type: OfferType;
  /** From sideWord. */
  readonly label: string;
}) {
  const colours = useColours();
  const gives = side === "sell";
  const colour = colours[gives ? "has" : "wants"];
  const point = (
    <Svg width={10} height={28} viewBox="0 0 10 28" aria-hidden>
      <Path d={gives ? POINT_OUT : CUT_IN} fill={colour} />
    </Svg>
  );
  return (
    <View style={styles.tag}>
      {!gives && point}
      <View style={[styles.body, gives ? styles.gives : styles.wants, { backgroundColor: colour }]}>
        <Text variant="meta" strong colour="ontag" cap={1.3} numberOfLines={1}>
          {label}
        </Text>
        <Icon name={icons[type]} size={15} colour="ontag" />
      </View>
      {gives && point}
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { flexDirection: "row", height: 28, flexShrink: 0, marginLeft: "auto" },
  body: { height: 28, flexDirection: "row", alignItems: "center", gap: 4 },
  gives: {
    borderTopLeftRadius: radius.tag,
    borderBottomLeftRadius: radius.tag,
    paddingLeft: 9,
    paddingRight: 3,
    marginRight: -1,
  },
  wants: {
    borderTopRightRadius: radius.tag,
    borderBottomRightRadius: radius.tag,
    paddingLeft: 6,
    paddingRight: 9,
    marginLeft: -1,
  },
});
