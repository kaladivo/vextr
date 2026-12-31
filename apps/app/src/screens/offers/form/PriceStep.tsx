import { useRef } from "react";
import { StyleSheet, type TextInputInstance, View } from "react-native";
import { useI18n } from "@/i18n";
import { type Currency, type PriceDraft, readAmount } from "@/model";
import { AmountField } from "@/screens/shared/AmountField";
import { ChoiceRows } from "@/screens/shared/ChoiceRows";
import { Chip, ChipWrap } from "@/ui/Chip";
import { Joined } from "@/ui/Joined";
import { ErrorLine } from "@/ui/Notes";
import { usePane } from "@/ui/theme";
import { usesMouse } from "@/ui/usesMouse";
import { PremiumBlock } from "./PremiumBlock";
import type { StepProps } from "./step";

const modes = [
  { mode: "amount", copy: "fixed" },
  { mode: "range", copy: "range" },
  { mode: "free", copy: "free" },
  { mode: "ask", copy: "makeOffer" },
] as const satisfies ReadonlyArray<{ mode: PriceDraft["mode"]; copy: string }>;

const currencies: readonly Currency[] = ["CZK", "EUR", "USD"];
/** The room one field needs in a row. */
const FIELD_ROOM = 165;
const units = [null, "hour", "day", "month"] as const;

export function PriceStep({ draft: { type, side, price }, change, problems }: StepProps) {
  const { t } = useI18n();
  const { width, left, right } = usePane();
  const maxField = useRef<TextInputInstance>(null);
  const { mode, amount, min, max, currency, per, premium } = price;
  const isBitcoin = type === "bitcoin";
  const set = (changes: Partial<PriceDraft>) => change({ price: { ...price, ...changes } });
  const [problem] = problems;
  const isWrong = (typed: string) =>
    problem !== undefined && (problem.reason === "min above max" || readAmount(typed) === null);
  const isRange = isBitcoin || mode === "range";
  const hasAmount = isRange || mode === "amount";
  const currencyRow = (
    <ChoiceRows
      caption={t("newOffer.price.currency")}
      label={currency}
      choices={currencies.map((value) => ({ value, label: value }))}
      chosen={currency}
      onChoose={(next) => set({ currency: next })}
    />
  );
  // Without a mouse the currencies open below their row, and that needs its whole width.
  const isOneRow = usesMouse && width - left - right >= FIELD_ROOM * (isRange ? 3 : 2);
  return (
    <>
      {!isBitcoin && (
        <View style={styles.modes}>
          <ChipWrap label={t("newOffer.price.question")}>
            {modes.map(({ mode: value, copy }) => (
              <Chip
                key={value}
                choice="one"
                label={t(`newOffer.price.modes.${copy}`)}
                chosen={mode === value}
                onPress={() => set({ mode: value })}
              />
            ))}
          </ChipWrap>
        </View>
      )}
      {hasAmount && (
        <Joined>
          <Joined sideBySide>
            {isRange ? (
              [
                <AmountField
                  key="min"
                  label={t("newOffer.price.from")}
                  value={min}
                  next={maxField}
                  placeholder={t("newOffer.price.pricePlaceholder")}
                  invalid={isWrong(min)}
                  onChange={(next) => set({ min: next })}
                />,
                <AmountField
                  key="max"
                  ref={maxField}
                  label={t("newOffer.price.to")}
                  value={max}
                  placeholder={t("newOffer.price.pricePlaceholder")}
                  invalid={isWrong(max)}
                  onChange={(next) => set({ max: next })}
                />,
              ]
            ) : (
              <AmountField
                label={t("newOffer.price.priceLabel")}
                value={amount}
                placeholder={t("newOffer.price.pricePlaceholder")}
                invalid={isWrong(amount)}
                onChange={(next) => set({ amount: next })}
              />
            )}
            {isOneRow && currencyRow}
          </Joined>
          {!isOneRow && currencyRow}
          {type === "service" && (
            <ChoiceRows
              caption={t("newOffer.price.unitLabel")}
              label={t(`newOffer.price.units.${per ?? "all"}`)}
              choices={units.map((value) => ({ value, label: t(`newOffer.price.units.${value ?? "all"}`) }))}
              chosen={per}
              onChoose={(next) => set({ per: next })}
            />
          )}
        </Joined>
      )}
      {problem && (
        <ErrorLine>
          {t(`newOffer.price.errors.${problem.reason === "min above max" ? "minGreaterThanMax" : "invalidAmount"}`)}
        </ErrorLine>
      )}
      {isBitcoin && (
        <PremiumBlock
          premium={premium}
          side={side ?? "sell"}
          currency={currency}
          onChange={(next) => set({ premium: next })}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({ modes: { paddingBottom: 12 } });
