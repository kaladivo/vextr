import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { COUNTRIES, type Country, model, useVerification } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { BackHeader } from "@/ui/Header";
import { Joined } from "@/ui/Joined";
import { ErrorLine, InfoRow, Intro, Note, SectionHeading } from "@/ui/Notes";
import { arrow, RadioRow, Row, RowText } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { useRoom } from "@/ui/theme";
import { Tile } from "@/ui/Tile";
import { Columns, TWO_COLUMNS } from "../parts/Columns";
import { useSecondsLeft } from "../parts/useSecondsLeft";
import { needsAnotherDoor, needsPatience, useSmsProblemWords } from "./smsWords";

const countryNames = { CZ: "bringPeople.phone.countries.cz", SK: "bringPeople.phone.countries.sk" } as const;

/** In threes, but only while typing at the end, or the caret would jump. */
const grouped = (next: string, before: string) => {
  const [digits, known] = [next.replace(/\D/g, ""), before.replace(/\D/g, "")];
  return digits.length > known.length && digits.startsWith(known) && !next.startsWith("+")
    ? digits.replace(/(\d{3})(?=\d)/g, "$1 ")
    : next;
};

function Countries({ chosen, onChoose }: { readonly chosen: Country; readonly onChoose: (country: Country) => void }) {
  const { t } = useI18n();
  const close = useCloseSheet();
  return (
    <Joined>
      {COUNTRIES.map(({ id }) => (
        <RadioRow
          key={id}
          title={t(countryNames[id])}
          chosen={id === chosen}
          onChoose={() => {
            onChoose(id);
            close();
          }}
        />
      ))}
    </Joined>
  );
}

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
  const [country, setCountry] = useState<Country>(language === "sk" ? "SK" : "CZ");
  const [typed, setTyped] = useState("");
  const [numberProblem, setNumberProblem] = useState<"invalidNumber" | "countryNotSupported" | null>(null);
  const [toConfirm, setToConfirm] = useState("");
  const [open, setOpen] = useState<"country" | "confirm" | null>(null);
  const wasSent = useRef(false);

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

  const check = () => {
    const outcome = model.phone.checkNumber(country, typed);
    if (outcome.ok) {
      setToConfirm(outcome.value);
      setOpen("confirm");
    } else setNumberProblem(outcome.reason === "invalid number" ? "invalidNumber" : "countryNotSupported");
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
        disabled={typed.replace(/\D/g, "").length < 9 || isBlocked}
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
              aria-label={`${t("bringPeople.phone.countryLabel")}, ${t(countryNames[country])}`}
              trailing={arrow}
            >
              <RowText label={t("bringPeople.phone.countryLabel")} title={t(countryNames[country])} />
            </Row>
            <Field
              label={t("bringPeople.phone.numberLabel")}
              value={typed}
              placeholder={t("bringPeople.phone.numberPlaceholder")}
              inputMode="tel"
              autoComplete="tel-national"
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
          {numberProblem && <ErrorLine>{t(`bringPeople.phone.errors.${numberProblem}`)}</ErrorLine>}
          {problem && !numberProblem && <ErrorLine>{problemWords(problem)}</ErrorLine>}
          {isWide && <View style={styles.button}>{button}</View>}
        </View>
        <View style={isWide && styles.beside}>
          <WhoSees />
        </View>
      </Columns>
      <Sheet open={open === "country"} onClose={() => setOpen(null)} title={t("bringPeople.phone.countryLabel")}>
        <Countries chosen={country} onChoose={setCountry} />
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
