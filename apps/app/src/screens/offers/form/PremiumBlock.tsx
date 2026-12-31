import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { type I18n, useI18n } from "@/i18n";
import { premiumWords } from "@/i18n/words";
import { type Currency, isExtreme, premiumEffect, type Rate, type Side, useRate, withPremium } from "@/model";
import { TileField } from "@/ui/Field";
import { InfoRow, SectionHeading } from "@/ui/Notes";
import { useInView } from "@/ui/scroll";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";
import { PremiumSlider } from "./PremiumSlider";

const resultWords = (i18n: I18n, premium: number, currency: Currency, rate: Rate) => {
  const { t, format } = i18n;
  if (premium === 0) return t("newOffer.price.premiumAtMarket");
  if (rate.state !== "known") return premiumWords(i18n, premium);
  const amount = format.money(Math.round(withPremium(rate.perBitcoin, premium) / 1000) * 1000, currency);
  const percent = format.number(Math.abs(premium), { decimals: 2, trim: true });
  return t(premium > 0 ? "newOffer.price.premiumAbove" : "newOffer.price.premiumBelow", { percent, amount });
};

const effectKeys = {
  "better price": "newOffer.price.betterPrice",
  "faster deal": "newOffer.price.fasterDeal",
  "at market": "newOffer.price.premiumAtMarket",
} as const;

/** How far from the market, what that means and what one bitcoin costs then. */
export function PremiumBlock({
  premium,
  side,
  currency,
  onChange,
}: {
  readonly premium: number;
  readonly side: Side;
  readonly currency: Currency;
  readonly onChange: (premium: number) => void;
}) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const rate = useRate(currency);
  const result = resultWords(i18n, premium, currency, rate);
  const label = t("newOffer.price.premiumLabel");
  return (
    <View {...useInView()}>
      <SectionHeading>{label}</SectionHeading>
      <Tile style={styles.tile}>
        <View style={styles.controls}>
          <View style={styles.slider}>
            <PremiumSlider value={premium} onChange={onChange} label={label} spokenValue={result} />
          </View>
          <PercentField label={t("newOffer.price.percentA11y")} value={premium} onChange={onChange} />
        </View>
        <View style={styles.ends}>
          <Text variant="meta" colour="ink2" style={styles.end}>
            {t(effectKeys[premiumEffect(side, -1)])}
          </Text>
          <Text variant="meta" colour="ink2" style={[styles.end, styles.right]}>
            {t(effectKeys[premiumEffect(side, 1)])}
          </Text>
        </View>
        <View accessibilityLiveRegion="polite">
          <Text variant="large" strong>
            {result}
          </Text>
          {rate.state === "known" && (
            <Text variant="meta" colour="ink2">
              {`${t("newOffer.price.liveRate", { rate: format.money(Math.round(rate.perBitcoin), currency) })}. ${format.updated(rate.at)}.`}
            </Text>
          )}
          {rate.state === "unknown" && (
            <Text variant="meta" colour="ink2">
              {t("newOffer.price.rateUnknown")}
            </Text>
          )}
        </View>
        {isExtreme(premium) && (
          <InfoRow icon="alert" colour="warn">
            {t("newOffer.price.extremeWarning")}
          </InfoRow>
        )}
      </Tile>
    </View>
  );
}

const readPercent = (typed: string) => {
  const text = typed.trim().replace(",", ".").replace("\u2212", "-");
  return /^[-+]?\d{1,3}(\.\d{1,2})?$/.test(text) ? Number(text) : null;
};

/** For exact numbers and for those the slider does not reach. */
function PercentField({
  label,
  value,
  onChange,
}: {
  readonly label: string;
  readonly value: number;
  readonly onChange: (value: number) => void;
}) {
  const { format } = useI18n();
  const [typed, setTyped] = useState<string | null>(null);
  const isValid = typed === null || typed === "" || typed === "-" || readPercent(typed) !== null;
  return (
    <View style={styles.field}>
      <TileField
        label={label}
        value={typed ?? format.number(value, { decimals: 2, trim: true })}
        invalid={!isValid}
        onChange={(text) => {
          setTyped(text);
          const percent = text === "" ? 0 : readPercent(text);
          if (percent !== null) onChange(percent);
        }}
        onBlur={() => setTyped(null)}
        selectTextOnFocus
        // The other number pads of iOS have no minus.
        keyboardType={Platform.OS === "ios" ? "numbers-and-punctuation" : "numeric"}
        textAlign="right"
        trailing={
          <Text colour="ink2" style={styles.percent}>
            %
          </Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { paddingVertical: 14, paddingHorizontal: 16 },
  controls: { flexDirection: "row", alignItems: "center", gap: 14 },
  slider: { flex: 1 },
  ends: { flexDirection: "row", gap: 8, paddingRight: 106, paddingBottom: 12 },
  end: { flex: 1 },
  right: { textAlign: "right" },
  field: { width: 92 },
  percent: { paddingLeft: 4, paddingRight: 10 },
});
