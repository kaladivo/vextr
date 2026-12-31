import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { countryNames } from "@/i18n/countryNames";
import { type Country, model, useCountries, usePeople, useVerification } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { BackHeader } from "@/ui/Header";
import { Joined } from "@/ui/Joined";
import { ErrorLine, InfoRow, Intro, Note, SectionHeading } from "@/ui/Notes";
import { arrow, Row, RowText } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { useRoom } from "@/ui/theme";
import { Tile } from "@/ui/Tile";
import { Columns, TWO_COLUMNS } from "../parts/Columns";
import { useSecondsLeft } from "../parts/useSecondsLeft";
import { CountryList } from "./CountryList";
import { needsAnotherDoor, needsPatience, useSmsProblemWords } from "./smsWords";

/** Of a mobile number, on some islands. */
const SHORTEST = 4;

/** In threes, but only while typing at the end, or the caret would jump. */
const grouped = (next: string, before: string) => {
  const [digits, known] = [next.replace(/\D/g, ""), before.replace(/\D/g, "")];
  return digits.length > known.length && digits.startsWith(known) && !next.startsWith("+")
    ? digits.replace(/(\d{3})(?=\d)/g, "$1 ")
    : next;
};

function ConfirmButtons({ onSend }: { readonly onSend: () => void }) {
  const { t } = useI18n();
  const close = useCloseSheet();
  return (
    <>
      <Button label={t("bringPeople.phone.confirmSend.confirm")} onPress={() => close(onSend)} />
      <Button kind="text" label={t("bringPeople.phone.confirmSend.edit")} onPress={() => close()} />
    </>
  );
}

function WhoSees() {
  const { t } = useI18n();
  return (
    <>
      <SectionHeading>{t("bringPeople.phone.whoSees")}</SectionHeading>
      <Tile style={styles.whoSees}>
        <InfoRow icon="message" title={t("account.about.privacyParties.smsProvider.title")}>
          {t("bringPeople.phone.privacyNotice")}
        </InfoRow>
        <InfoRow icon="server" title={t("account.about.privacyParties.verifier.title")}>
          {t("bringPeople.phone.directoryNotice")}
        </InfoRow>
      </Tile>
    </>
  );
}

/** `from` is where to go after the code. Without it the contacts come next. */
export function PhoneScreen({ from }: { readonly from?: "account" | undefined }) {
  const { t, language } = useI18n();
  const router = useRouter();
  const { isWide } = useRoom();
  const goBack = useGoBack(from === "account" ? "/account/me" : "/bring");
  const verification = useVerification();
  const problemWords = useSmsProblemWords();
  const countries = useCountries();
  const [chosen, setChosen] = useState<Country | null>(null);
  const [toRenew = ""] = usePeople().questions.flatMap((question) =>
    question.type === "confirm again" && question.source === "phone" ? question.value : [],
  );
  const [typed, setTyped] = useState(toRenew);
  const [numberProblem, setNumberProblem] = useState<"invalid number" | "offline" | null>(null);
  const [toConfirm, setToConfirm] = useState("");
  const [open, setOpen] = useState<"country" | "confirm" | null>(null);
  const wasSent = useRef(false);

  const country = countries?.of(typed) ?? chosen ?? countries?.own ?? null;
  const callingCode = countries?.all.find(({ id }) => id === country)?.callingCode ?? "";
  const countryTitle = country ? `${countryNames(language)(country)} (${callingCode})` : "";

  const { step } = verification;
  const sending = step === "number" && verification.sending;
  const problem = step === "number" ? verification.problem : null;
  const secondsLeft = useSecondsLeft(step === "number" ? verification.sendAgainAt : null);
  const isBlocked = needsPatience(problem) && secondsLeft > 0;

  useEffect(() => {
    if (step !== "code" || !wasSent.current) return;
    wasSent.current = false;
    router.push({ pathname: "/bring/code", params: from ? { from } : {} });
  }, [from, router, step]);

  const choose = (next: Country) => {
    setChosen(next);
    // A code that was typed with the number would win over the choice.
    if (countries?.of(typed)) setTyped(grouped(typed.replace(/\D/g, "").replace(/^00/, "").slice(callingCode.length - 1), ""));
    setNumberProblem(null);
  };
  const check = async () => {
    const outcome = await model.phone.checkNumber(country, typed);
    if (outcome.ok) {
      setToConfirm(outcome.value);
      setOpen("confirm");
    } else setNumberProblem(outcome.reason);
  };
  const send = () => {
    wasSent.current = true;
    if (step !== "number") model.phone.changeNumber();
    model.phone.sendCode(toConfirm);
  };

  const button = needsAnotherDoor(problem) ? (
    <>
      <Button label={t("bringPeople.contacts.denied.useQr")} onPress={() => router.push("/bring/qr")} />
      <Button kind="text" label={t("common.actions.retry")} onPress={check} />
    </>
  ) : (
    <>
      <Button
        label={t("bringPeople.phone.submit")}
        busy={sending}
        disabled={typed.replace(/\P{Nd}/gu, "").length < SHORTEST || isBlocked}
        onPress={check}
      />
      {isBlocked && (
        <Note>{t("bringPeople.smsCode.resendInMinutes", { minutes: String(Math.ceil(secondsLeft / 60)) })}</Note>
      )}
    </>
  );

  return (
    <Screen maxWidth={TWO_COLUMNS} header={<BackHeader onBack={goBack} />} footer={isWide ? undefined : button}>
      <Intro title={t("bringPeople.phone.title")}>{t("bringPeople.phone.countryHelper")}</Intro>
      <Columns>
        <View>
          <Joined>
            <Row
              onPress={() => setOpen("country")}
              disabled={!countries}
              aria-label={`${t("bringPeople.phone.countryLabel")}, ${countryTitle}`}
              trailing={arrow}
            >
              <RowText label={t("bringPeople.phone.countryLabel")} title={countryTitle} />
            </Row>
            <Field
              label={t("bringPeople.phone.numberLabel")}
              value={typed}
              inputMode="tel"
              autoComplete="tel"
              textContentType="telephoneNumber"
              autoFocus={isWide}
              editable={!sending}
              invalid={numberProblem !== null}
              onChange={(next) => {
                setTyped(grouped(next, typed));
                setNumberProblem(null);
              }}
              onSubmitEditing={check}
            />
          </Joined>
          {numberProblem && <ErrorLine>{problemWords(numberProblem)}</ErrorLine>}
          {problem && !numberProblem && <ErrorLine>{problemWords(problem)}</ErrorLine>}
          {isWide && <View style={styles.button}>{button}</View>}
        </View>
        <View style={isWide && styles.beside}>
          <WhoSees />
        </View>
      </Columns>
      <Sheet open={open === "country"} onClose={() => setOpen(null)} title={t("bringPeople.phone.countryLabel")}>
        {countries && <CountryList countries={countries} chosen={country} onChoose={choose} />}
      </Sheet>
      <Sheet
        open={open === "confirm"}
        onClose={() => setOpen(null)}
        title={t("bringPeople.phone.confirmSend.title", { number: toConfirm })}
        intro={t("bringPeople.phone.confirmSend.body")}
        footer={<ConfirmButtons onSend={send} />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  whoSees: { paddingBottom: 14, paddingHorizontal: 12, paddingTop: 2 },
  button: { paddingTop: 14, gap: 8 },
  beside: { marginTop: -44 },
});
