import { useRef, useState } from "react";
import { StyleSheet, type TextInputInstance, View } from "react-native";
import { useI18n } from "@/i18n";
import { bitcoinQuestions, paymentWords, premiumWords } from "@/i18n/words";
import {
  type Chat,
  changedTerms,
  model,
  type Money,
  networksOf,
  NO_TERMS,
  type Payment,
  PAYMENTS,
  possiblePayments,
  premiumOf,
  safetyTips,
  type TradeTerms,
  useRate,
  withPremium,
} from "@/model";
import { AmountField } from "@/screens/shared/AmountField";
import { Button } from "@/ui/Button";
import { Chip, ChipWrap } from "@/ui/Chip";
import { Field } from "@/ui/Field";
import { Joined } from "@/ui/Joined";
import { ErrorLine, SectionHeading } from "@/ui/Notes";
import { arrow, Row } from "@/ui/Row";
import { SheetScreen, useCloseSheet } from "@/ui/sheet";
import { Text } from "@/ui/Text";
import { useRoom } from "@/ui/theme";
import { OpenChat } from "./OpenChat";
import { SafetyLines } from "./Safety";
import { readTyped, type TermsProblem, typedFrom, type TypedTerms } from "./typedTerms";
import { currencyOf } from "./useTrade";
import { WhenSheet } from "./WhenSheet";

const MAX_PLACE = 100;

export function ProposeScreen({ id }: { readonly id: string }) {
  return <OpenChat id={id}>{(chat) => <Propose chat={chat} />}</OpenChat>;
}

/** The current terms, or what the offer already says. */
const startOf = ({ trade, offer }: Chat): TradeTerms => {
  if (trade.state !== "none") return trade.terms;
  const { price, payments } = offer;
  const fixed: Money | null =
    price.type === "amount"
      ? { amount: price.amount, currency: price.currency }
      : "min" in price && price.min === price.max
        ? { amount: price.max, currency: price.currency }
        : null;
  return { ...NO_TERMS, price: fixed, payments };
};

const useTermsForm = (chat: Chat) => {
  const isNew = chat.trade.state === "none";
  const [start] = useState(() => ({ terms: startOf(chat), isProposed: !isNew }));
  const [typed, setTyped] = useState(() => {
    const from = typedFrom(start);
    return { ...from, payments: possiblePayments({ type: chat.offer.type, payments: from.payments }) };
  });
  const change = (part: Partial<TypedTerms>) => setTyped((before) => ({ ...before, ...part }));
  const { offer } = chat;
  const currency = currencyOf(chat);
  const market = useRate(currency);
  const isBitcoin = offer.type === "bitcoin";
  const premium = "premium" in offer.price ? offer.price.premium : 0;
  const suggestedRate =
    isBitcoin && market.state === "known" ? String(Math.round(withPremium(market.perBitcoin, premium))) : "";
  const { terms, problem } = readTyped(typed, { start, currency, suggestedRate });
  return {
    isBitcoin,
    currency,
    typed,
    change,
    suggestedRate,
    togglePayment: (payment: Payment) =>
      change({
        payments: PAYMENTS.filter((other) => typed.payments.includes(other) !== (other === payment)),
      }),
    terms,
    problem,
    /** Percent over the market. */
    premium: terms.rate && market.state === "known" ? premiumOf(Number(terms.rate.amount), market.perBitcoin) : null,
    canSend: isNew || problem !== null || changedTerms(start.terms, terms).length > 0,
  };
};

type TermsForm = ReturnType<typeof useTermsForm>;

function Propose({ chat }: { readonly chat: Chat }) {
  const { t } = useI18n();
  const form = useTermsForm(chat);
  const [hasTried, setHasTried] = useState(false);
  const problem = hasTried ? form.problem : null;
  return (
    <SheetScreen
      fallback={{ pathname: "/chat/[id]", params: { id: chat.id } }}
      title={t("chats.trade.sheet.title")}
      intro={t("chats.trade.sheet.subtitle")}
      width={560}
      footer={<Send chatId={chat.id} form={form} problem={problem} onTry={() => setHasTried(true)} />}
    >
      <Terms form={form} pays={(chat.offer.side === "sell") !== chat.offer.mine} problem={problem} />
      <SafetyLines tips={safetyTips(chat.offer, chat.offer.mine, form.terms)} />
    </SheetScreen>
  );
}

function Terms({
  form,
  pays,
  problem,
}: {
  readonly form: TermsForm;
  /** Pays money, and in a bitcoin trade gets the bitcoin. */
  readonly pays: boolean;
  readonly problem: TermsProblem | null;
}) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const [isPickingTime, setIsPickingTime] = useState(false);
  const rateField = useRef<TextInputInstance>(null);
  const placeField = useRef<TextInputInstance>(null);
  const { isBitcoin, currency, change } = form;
  const { amount, rate, place, time, payments } = form.typed;
  const questions = isBitcoin && bitcoinQuestions(i18n, { pays, currency });
  const paymentChips = (question: string, choices: readonly Payment[]) => (
    <>
      <SectionHeading>{question}</SectionHeading>
      <ChipWrap label={question}>
        {choices.map((payment) => (
          <Chip
            key={payment}
            label={paymentWords(i18n, [payment])}
            chosen={payments.includes(payment)}
            onPress={() => form.togglePayment(payment)}
          />
        ))}
      </ChipWrap>
    </>
  );
  const amountField = (
    <AmountField
      label={`${t("chats.trade.fields.amount")} · ${format.currency(currency)}`}
      placeholder={t("chats.trade.sheet.amountPlaceholder")}
      value={amount}
      next={isBitcoin ? rateField : placeField}
      onChange={(text) => change({ amount: text })}
      invalid={problem === "bad amount" || problem === "rate without amount"}
    />
  );
  return (
    <>
      <Joined>
        {isBitcoin ? (
          <Joined sideBySide>
            {amountField}
            <AmountField
              label={t("chats.trade.sheet.pricePerBitcoin")}
              ref={rateField}
              next={placeField}
              value={rate ?? ""}
              placeholder={rate === null ? form.suggestedRate : t("chats.trade.notSet")}
              onChange={(text) => change({ rate: text })}
              invalid={problem === "bad rate"}
            />
          </Joined>
        ) : (
          amountField
        )}
        <Field
          ref={placeField}
          label={t("chats.trade.fields.place")}
          placeholder={t(isBitcoin ? "chats.trade.sheet.publicPlacePlaceholder" : "chats.trade.sheet.placePlaceholder")}
          value={place}
          onChange={(text) => change({ place: text })}
          maxLength={MAX_PLACE}
          enterKeyHint="done"
        />
        <Row
          trailing={arrow}
          onPress={() => setIsPickingTime(true)}
          aria-label={[
            t("chats.trade.fields.time"),
            time === null ? t("chats.trade.sheet.timePlaceholder") : format.dayTime(time),
          ].join(", ")}
        >
          <Text variant="meta" colour="ink2">
            {t("chats.trade.fields.time")}
          </Text>
          <Text variant="large" strong colour={time === null ? "ink2" : "ink"}>
            {time === null ? t("chats.trade.sheet.timePlaceholder") : format.dayTime(time)}
          </Text>
        </Row>
      </Joined>
      {form.terms.sats !== null && (
        <Text strong accessibilityLiveRegion="polite" style={styles.bitcoin}>
          {[format.bitcoin(form.terms.sats), form.premium !== null && premiumWords(i18n, form.premium)]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      )}
      {questions
        ? paymentChips(questions.network, networksOf({ type: "bitcoin", payments: PAYMENTS }))
        : paymentChips(t("chats.trade.fields.payment"), PAYMENTS)}
      <WhenSheet open={isPickingTime} onClose={() => setIsPickingTime(false)} time={time} onChoose={(chosen) => change({ time: chosen })} />
    </>
  );
}

function Send({
  chatId,
  form,
  problem,
  onTry,
}: {
  readonly chatId: string;
  readonly form: TermsForm;
  readonly problem: TermsProblem | null;
  /** From then on the form says what is wrong. */
  readonly onTry: () => void;
}) {
  const { t } = useI18n();
  const { hasRail } = useRoom();
  const close = useCloseSheet();
  const problems = {
    empty: "chats.trade.sheet.emptyError",
    "bad amount": "chats.trade.sheet.invalidAmount",
    "bad rate": "chats.trade.sheet.invalidAmount",
    "rate without amount": "chats.trade.sheet.rateNeedsAmount",
  } as const;
  const send = () => {
    onTry();
    if (form.problem === null && model.chats.propose(chatId, form.terms).ok) close();
  };
  return (
    <>
      {problem && (
        <View style={styles.problem}>
          <ErrorLine>{t(problems[problem])}</ErrorLine>
        </View>
      )}
      <View style={styles.buttons}>
        {hasRail && <Button kind="quiet" label={t("common.actions.cancel")} onPress={() => close()} />}
        <Button grow label={t("chats.trade.sheet.proposeButton")} disabled={!form.canSend} onPress={send} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  bitcoin: { paddingTop: 10, paddingHorizontal: 4 },
  problem: { marginTop: -8, paddingBottom: 10 },
  buttons: { flexDirection: "row", gap: 8 },
});
