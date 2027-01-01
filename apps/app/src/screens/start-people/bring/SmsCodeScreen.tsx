import { Redirect, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model, useVerification } from "@/model";
import { Button } from "@/ui/Button";
import { CodeField } from "@/ui/Field";
import { BackHeader } from "@/ui/Header";
import { ErrorLine, Intro, Note } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { TWO_COLUMNS } from "../parts/Columns";
import { useSecondsLeft } from "../parts/useSecondsLeft";
import { needsAnotherDoor, useSmsProblemWords } from "./smsWords";

const LENGTH = 6;

export function SmsCodeScreen({ from }: { readonly from?: "account" | undefined }) {
  const { t } = useI18n();
  const router = useRouter();
  const verification = useVerification();
  const problemWords = useSmsProblemWords();
  const [digits, setDigits] = useState("");
  const secondsLeft = useSecondsLeft(verification.step === "code" ? verification.sendAgainAt : null);
  const isVerified = verification.step === "verified";

  useEffect(() => {
    if (!isVerified) return;
    if (from === "account") router.dismissTo("/account/me");
    else {
      router.dismissTo("/bring");
      router.push("/bring/contacts");
    }
  }, [from, isVerified, router]);

  if (isVerified) return null;
  if (verification.step === "number") return <Redirect href="/bring/phone" />;

  const { number, checking, sending, problem } = verification;
  const isUsedUp = problem === "too many tries" || problem === "expired";
  const isWrong = problem === "wrong code" && digits.length === LENGTH;
  const isShown = !needsAnotherDoor(problem);

  const change = (next: string) => {
    if (checking) return;
    setDigits(next);
    if (next.length === LENGTH && next !== digits) model.phone.confirmCode(next);
  };
  const leave = () => router.dismissTo("/bring/phone");
  const sendAgain = () => {
    setDigits("");
    model.phone.sendCodeAgain();
  };

  return (
    <Screen
      maxWidth={TWO_COLUMNS}
      header={
        <BackHeader
          onBack={leave}
          action={<Button small kind="text" label={t("bringPeople.smsCode.changeNumber")} onPress={leave} />}
        />
      }
    >
      <View style={styles.column}>
        <Intro title={t("bringPeople.smsCode.title")}>
          {t.rich("bringPeople.smsCode.body", {
            number: (
              <Text key="number" variant="large" strong>
                {number}
              </Text>
            ),
          })}
        </Intro>
        {isShown && (
          <CodeField
            label={t("bringPeople.smsCode.label")}
            value={isUsedUp ? "" : digits}
            onChange={change}
            invalid={isWrong}
            locked={sending || isUsedUp}
            autoFocus
          />
        )}
        {problem && <ErrorLine>{problemWords(problem)}</ErrorLine>}
        <View style={styles.button}>
          {!isShown ? (
            <>
              <Button label={t("bringPeople.contacts.denied.useQr")} onPress={() => router.push("/bring/qr")} />
              <Button kind="text" label={t("common.actions.retry")} onPress={sendAgain} />
            </>
          ) : isUsedUp ? (
            <Button label={t("bringPeople.smsCode.resend")} busy={sending} onPress={sendAgain} />
          ) : (
            <>
              <Button
                label={t("bringPeople.smsCode.submit")}
                busy={checking}
                disabled={digits.length < LENGTH || isWrong}
                onPress={() => model.phone.confirmCode(digits)}
              />
              {secondsLeft > 0 ? (
                <Note>
                  {secondsLeft > 120
                    ? t("bringPeople.smsCode.resendInMinutes", { minutes: String(Math.ceil(secondsLeft / 60)) })
                    : t("bringPeople.smsCode.resendIn", { seconds: secondsLeft })}
                </Note>
              ) : (
                <Button kind="text" busy={sending} label={t("bringPeople.smsCode.resend")} onPress={sendAgain} />
              )}
            </>
          )}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: { width: "100%", maxWidth: 440 },
  button: { paddingTop: 14, gap: 4 },
});
