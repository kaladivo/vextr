import { useRef } from "react";
import { StyleSheet, type TextInputInstance, View } from "react-native";
import { useI18n } from "@/i18n";
import { type Currency, type OfferDraft, type PriceDraft, priceModeOf, readAmount, readPrice, useRate } from "@/model";
import { bitcoinRange } from "@/screens/market/offer/OfferFactsBlock";
import { AmountField } from "@/screens/shared/AmountField";
import { ChoiceRows } from "@/screens/shared/ChoiceRows";
import { Chip, ChipWrap } from "@/ui/Chip";
import { Joined } from "@/ui/Joined";
import { ErrorLine } from "@/ui/Notes";
import { Text } from "@/ui/Text";
import { usePane } from "@/ui/theme";
import { usesMouse } from "@/ui/usesMouse";
import { PremiumBlock } from "./PremiumBlock";
import type { StepProps } from "./step";

type Mode = { readonly mode: PriceDraft["mode"]; readonly copy: "amount" | "fixed" | "range" | "free" | "makeOffer" };

const bitcoinModes: readonly Mode[] = [
  { mode: "amount", copy: "amount" },
  { mode: "range", copy: "range" },
];
const modes: readonly Mode[] = [
  { mode: "amount", copy: "fixed" },
  { mode: "range", copy: "range" },
  { mode: "free", copy: "free" },
  { mode: "ask", copy: "makeOffer" },
];

const currencies: readonly Currency[] = ["CZK", "EUR", "USD"];
/** The room one field needs in a row. */
const FIELD_ROOM = 165;
const units = [null, "hour", "day", "month"] as const;

export function PriceStep({ draft, change, problems, onEnter }: StepProps) {
  const { type, side, price } = draft;
  const { t } = useI18n();
  const { width, left, right } = usePane();
  const maxField = useRef<TextInputInstance>(null);
  const { amount, min, max, currency, per, premium } = price;
  const isBitcoin = type === "bitcoin";
  const set = (changes: Partial<PriceDraft>) => change({ price: { ...price, ...changes } });
  const [problem] = problems;
  const isWrong = (typed: string) =>
    problem !== undefined && (problem.reason === "min above max" || readAmount(typed) === null);
  const mode = priceModeOf(draft);
  const isRange = mode === "range";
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
      <View style={styles.modes}>
        <ChipWrap label={t("newOffer.price.question")}>
          {(isBitcoin ? bitcoinModes : modes).map(({ mode: value, copy }) => (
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
                  onEnter={onEnter}
                  onChange={(next) => set({ max: next })}
                />,
              ]
            ) : (
              <AmountField
                label={t("newOffer.price.priceLabel")}
                value={amount}
                placeholder={t("newOffer.price.pricePlaceholder")}
                invalid={isWrong(amount)}
                onEnter={onEnter}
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
      {isBitcoin && <InBitcoin draft={draft} />}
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

/** "You give about 0.0054 BTC", as soon as the amount can be read. */
function InBitcoin({ draft }: { readonly draft: OfferDraft }) {
  const i18n = useI18n();
  const rate = useRate(draft.price.currency);
  const price = readPrice(draft);
  if (rate.state !== "known" || price?.type !== "bitcoin") return null;
  const label = i18n.t(draft.side === "buy" ? "offerDetail.youGet" : "offerDetail.youGive");
  return (
    <Text strong accessibilityLiveRegion="polite" style={styles.bitcoin}>
      {`${label} ${bitcoinRange(i18n, price, rate.perBitcoin)}`}
    </Text>
  );
}

const styles = StyleSheet.create({ modes: { paddingBottom: 12 }, bitcoin: { paddingTop: 10, paddingHorizontal: 4 } });
