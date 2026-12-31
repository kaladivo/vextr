import type { Translate } from "@/i18n";

export const REASONS = ["scam", "goods", "sexual", "hate", "child", "other"] as const;
export type Reason = (typeof REASONS)[number];

export type Reported =
  | { readonly type: "offer"; readonly title: string; readonly text: string; readonly photos: readonly string[] }
  | { readonly type: "message"; readonly text: string; readonly photos: readonly string[] };

export type Mail = { readonly subject: string; readonly body: string };

const LONGEST = 500;
/** Invites, recovery keys and nsecs are at least this long, and somebody may have written one into the text. */
const KEY = /[\w-]{30,}/g;
/** Half of an emoji, which a cut can leave, does not fit into a link. */
const HALF = /\p{Cs}/gu;
const excerptOf = (text: string) => text.replace(KEY, "…").slice(0, LONGEST).replace(HALF, "");

/** Only what was reported. It never says through whom an offer came. */
export function reportMail(t: Translate, reason: Reason, reported: Reported): Mail {
  const excerpt = excerptOf(reported.text);
  const { photos } = reported;
  return {
    subject: t("report.mail.subject", { reason: t(`report.shortReasons.${reason}`) }),
    body: [
      reported.type === "offer"
        ? t("report.mail.bodyOffer", { title: excerptOf(reported.title), excerpt })
        : t("report.mail.bodyMessage", { excerpt }),
      photos.length > 0 && t("report.mail.photos", { urls: photos.join("\n") }),
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

export const mailLink = (address: string, mail?: Mail) =>
  `mailto:${address}${mail ? `?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body.replaceAll("\n", "\r\n"))}` : ""}`;
