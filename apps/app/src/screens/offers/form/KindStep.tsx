import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import type { OfferType, Side } from "@/model";
import { useFitsTwo } from "@/screens/shared/useFitsTwo";
import { Icon, type IconName } from "@/ui/Icon";
import { Row, RowText } from "@/ui/Row";
import { Joined } from "@/ui/Joined";
import { Text } from "@/ui/Text";
import { Radio } from "@/ui/Toggle";
import { Touch } from "@/ui/Touch";
import type { StepProps } from "./step";

const types = [
  { type: "bitcoin", icon: "bitcoin", copy: "bitcoin" },
  { type: "item", icon: "item", copy: "thing" },
  { type: "service", icon: "service", copy: "service" },
] as const satisfies ReadonlyArray<{ type: OfferType; icon: IconName; copy: string }>;

const sides = [
  { side: "sell", copy: "have" },
  { side: "buy", copy: "want" },
] as const satisfies ReadonlyArray<{ side: Side; copy: string }>;

export function KindStep({ draft: { type, side }, change }: StepProps) {
  const { t } = useI18n();
  const fitsTwo = useFitsTwo();
  return (
    <>
      <View role="radiogroup" aria-label={t("newOffer.what.question")} style={styles.types}>
        {types.map(({ type: value, icon, copy }) => (
          <TypeButton
            key={value}
            icon={icon}
            label={t(`newOffer.what.${copy}`)}
            chosen={type === value}
            wide={!fitsTwo}
            onChoose={() => change({ type: value })}
          />
        ))}
      </View>
      <Text variant="heading" level={2} style={styles.side}>
        {t("newOffer.side.question")}
      </Text>
      <View role="radiogroup" aria-label={t("newOffer.side.question")}>
        <Joined sideBySide={fitsTwo}>
          {sides.map(({ side: value, copy }) => {
            const label = t(`newOffer.side.${copy}`);
            const chosen = side === value;
            return (
              <Row
                key={value}
                role="radio"
                aria-checked={chosen}
                aria-label={label}
                selected={chosen}
                onPress={() => change({ side: value })}
                trailing={<Radio on={chosen} />}
              >
                <RowText title={label} selected={chosen} />
              </Row>
            );
          })}
        </Joined>
      </View>
    </>
  );
}

function TypeButton({
  icon,
  label,
  chosen,
  wide,
  onChoose,
}: {
  readonly icon: IconName;
  readonly label: string;
  readonly chosen: boolean;
  /** Alone in its line. */
  readonly wide: boolean;
  readonly onChoose: () => void;
}) {
  const colour = chosen ? "onsoft" : "ink";
  return (
    <Touch
      role="radio"
      aria-checked={chosen}
      aria-label={label}
      onPress={onChoose}
      background={chosen ? "soft" : "tile"}
      style={[styles.type, wide && styles.wide]}
    >
      <Icon name={icon} size={28} colour={colour} />
      <Text variant="large" strong centred colour={colour}>
        {label}
      </Text>
    </Touch>
  );
}

const styles = StyleSheet.create({
  types: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  type: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 100,
    minHeight: 104,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 10,
  },
  wide: { flexBasis: "100%", minHeight: 0, flexDirection: "row", padding: 16 },
  side: { paddingTop: 26, paddingBottom: 12, paddingHorizontal: 4 },
});
