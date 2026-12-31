import { useI18n } from "@/i18n";
import type { CodeProblem } from "@/model";

/** What went wrong with a text message or its code, and what to do about it. */
export const useSmsProblemWords = () => {
  const { t } = useI18n();
  return (problem: CodeProblem) =>
    ({
      "invalid number": t("bringPeople.phone.errors.invalidNumber"),
      "country not supported": t("bringPeople.phone.errors.countryNotSupported"),
      "sms unavailable": t("bringPeople.smsCode.errors.smsUnavailable"),
      "daily limit": t("bringPeople.smsCode.errors.dailyLimit"),
      "too many requests": t("everywhere.errors.rateLimited"),
      "too many codes": t("bringPeople.smsCode.errors.tooManyCodes"),
      "wrong clock": t("everywhere.errors.wrongClock"),
      offline: t("everywhere.errors.network"),
      failed: t("everywhere.errors.unexpected"),
      "wrong code": t("bringPeople.smsCode.errors.wrongCode"),
      "too many tries": t("bringPeople.smsCode.errors.tooManyTries"),
      expired: t("bringPeople.smsCode.errors.expired"),
    })[problem];
};

/** The same button works again only at `sendAgainAt`. */
export const needsPatience = (problem: CodeProblem | null) => problem === "too many requests" || problem === "too many codes";

/** No code will come soon, so another door is the way on. */
export const needsAnotherDoor = (problem: CodeProblem | null) =>
  problem === "sms unavailable" || problem === "daily limit" || problem === "country not supported";
