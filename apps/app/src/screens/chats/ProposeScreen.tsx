import { useRef, useState } from "react";
import { StyleSheet, type TextInputInstance, View } from "react-native";
import { useI18n } from "@/i18n";
import { bitcoinQuestions, paymentWords, premiumWords } from "@/i18n/words";
import {
  type Chat,
  changedTerms,
  model,
  type Money,
  moneyOf,
  networksOf,
  NO_TERMS,
  type Payment,
  PAYMENTS,
  premiumOf,
  readAmount,
  safetyTips,
  satsFor,
  type Seconds,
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

/** Null when it is no amount, or zero. */
const toAmount = (typed: string) => {
  const amount = readAmount(typed);
  return Number(amount) > 0 ? amount : null;
};

/** What was typed, as terms. An amount that makes no sense comes back as "invalid". */
const useTermsForm = (chat: Chat) => {
  const [start] = useState(() => startOf(chat));
  const { offer } = chat;
  const isNew = chat.trade.state === "none";
  const currency = currencyOf(chat);
  const market = useRate(currency);
  const isBitcoin = offer.type === "bitcoin";
  const premium = "premium" in offer.price ? offer.price.premium : 0;
  const [amount, setAmount] = useState(start.price?.amount ?? "");
  const [typedRate, setRate] = useState<string | null>(null);
  const [place, setPlace] = useState(start.place ?? "");
  const [time, setTime] = useState<Seconds | null>(start.time);
  const [payments, setPayments] = useState<readonly Payment[]>(start.payments);

  const offered = market.state === "known" ? String(Math.round(withPremium(market.perBitcoin, premium))) : "";
  const rate = typedRate ?? start.rate?.amount ?? offered;
  const price = toAmount(amount);
  const perBitcoin = toAmount(rate);
  const hasPrice = amount.trim() !== "";
  const isBadAmount = hasPrice && price === null;
  const isBadRate = isBitcoin && hasPrice && rate.trim() !== "" && perBitcoin === null;
  const hasRate = isBitcoin && price !== null && perBitcoin !== null;
  const typedPrice = {
    price: price === null ? null : { amount: price, currency },
    sats: hasRate ? satsFor(Number(price), Number(perBitcoin)) : null,
    rate: hasRate ? { amount: perBitcoin, currency } : null,
  };
  // The other side may have rounded the bitcoin in another way, which is no change of the price.
  const isSamePrice = !isNew && typedRate === null && price === start.price?.amount;
  const terms: TradeTerms = {
    ...(isSamePrice ? { price: start.price, sats: start.sats, rate: start.rate } : typedPrice),
    place: place.trim() || null,
    time,
    payments,
  };
  return {
    isBitcoin,
    currency,
    fields: { amount, rate, place, time, payments },
    setAmount,
    setRate,
    setPlace,
    setTime,
    togglePayment: (payment: Payment) =>
      setPayments(
        payments.includes(payment)
          ? payments.filter((other) => other !== payment)
          : PAYMENTS.filter((other) => other === payment || payments.includes(other)),
      ),
    isBadAmount,
    isBadRate,
    terms,
    /** Percent over the market. */
    premium: hasRate && market.state === "known" ? premiumOf(Number(perBitcoin), market.perBitcoin) : null,
    isChanged: changedTerms(start, terms).length > 0 || isBadAmount || isBadRate,
    isNew,
  };
};

type TermsForm = ReturnType<typeof useTermsForm>;
type Problem = "empty" | "invalid" | null;

function Propose({ chat }: { readonly chat: Chat }) {
  const { t } = useI18n();
  const form = useTermsForm(chat);
  const [problem, setProblem] = useState<Problem>(null);
  return (
    <SheetScreen
      fallback={{ pathname: "/chat/[id]", params: { id: chat.id } }}
      title={t("chats.trade.sheet.title")}
      intro={t("chats.trade.sheet.subtitle")}
      width={560}
      footer={<Send chatId={chat.id} form={form} problem={problem} onProblem={setProblem} />}
    >
      <Terms form={form} pays={(chat.offer.side === "sell") !== chat.offer.mine} showsProblem={problem === "invalid"} />
      <SafetyLines tips={safetyTips(chat.offer, chat.offer.mine, form.terms)} />
    </SheetScreen>
  );
}

function Terms({
  form,
  pays,
  showsProblem,
}: {
  readonly form: TermsForm;
  /** Pays money, and in a bitcoin trade gets the bitcoin. */
  readonly pays: boolean;
  readonly showsProblem: boolean;
}) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const [isPickingTime, setIsPickingTime] = useState(false);
  const rateField = useRef<TextInputInstance>(null);
  const placeField = useRef<TextInputInstance>(null);
  const { isBitcoin, currency, fields } = form;
  const { amount, rate, place, time, payments } = fields;
  const questions = isBitcoin && bitcoinQuestions(i18n, { pays, currency });
  const type = isBitcoin ? "bitcoin" : "item";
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
      onChange={form.setAmount}
      invalid={showsProblem && form.isBadAmount}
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
              value={rate}
              onChange={form.setRate}
              invalid={showsProblem && form.isBadRate}
            />
          </Joined>
        ) : (
          amountField
        )}
        <Field
          ref={placeField}
          label={t("chats.trade.fields.place")}
          placeholder={t("chats.trade.sheet.placePlaceholder")}
          value={place}
          onChange={form.setPlace}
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
      {paymentChips(
        questions ? questions.money : t("chats.trade.fields.payment"),
        moneyOf({ type, payments: PAYMENTS }),
      )}
      {questions && paymentChips(questions.network, networksOf({ type, payments: PAYMENTS }))}
      <WhenSheet open={isPickingTime} onClose={() => setIsPickingTime(false)} time={time} onChoose={form.setTime} />
    </>
  );
}

function Send({
  chatId,
  form,
  problem,
  onProblem,
}: {
  readonly chatId: string;
  readonly form: TermsForm;
  readonly problem: Problem;
  readonly onProblem: (problem: Problem) => void;
}) {
  const { t } = useI18n();
  const { hasRail } = useRoom();
  const close = useCloseSheet();
  const send = () => {
    if (form.isBadAmount || form.isBadRate) return onProblem("invalid");
    const sent = model.chats.propose(chatId, form.terms);
    if (sent.ok) close();
    else onProblem(sent.reason === "empty" ? "empty" : "invalid");
  };
  return (
    <>
      {problem && (
        <View style={styles.problem}>
          <ErrorLine>
            {problem === "empty" ? t("chats.trade.sheet.emptyError") : t("chats.trade.sheet.invalidAmount")}
          </ErrorLine>
        </View>
      )}
      <View style={styles.buttons}>
        {hasRail && <Button kind="quiet" label={t("common.actions.cancel")} onPress={() => close()} />}
        <Button
          grow
          label={t("chats.trade.sheet.proposeButton")}
          disabled={!form.isNew && !form.isChanged}
          onPress={send}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  bitcoin: { paddingTop: 10, paddingHorizontal: 4 },
  problem: { marginTop: -8, paddingBottom: 10 },
  buttons: { flexDirection: "row", gap: 8 },
});
