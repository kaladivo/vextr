import { type TextKey, useI18n } from "@/i18n";
import type { SafetyTip } from "@/model";
import type { IconName } from "@/ui/Icon";
import { InfoRow } from "@/ui/Notes";
import { Sheet } from "@/ui/sheet";

const lines = {
  "pays cash": { icon: "cash", text: "chats.trade.safetyBuyer" },
  "gets cash": { icon: "cash", text: "chats.trade.safetySeller" },
  onchain: { icon: "time", text: "chats.trade.safetyOnChain" },
} as const satisfies Partial<Record<SafetyTip, { readonly icon: IconName; readonly text: TextKey }>>;

/** What matters for exactly these terms. The general advice is in the sheet below. */
export function SafetyLines({ tips }: { readonly tips: readonly SafetyTip[] }) {
  const { t } = useI18n();
  return tips.map((tip) => {
    if (!(tip in lines)) return null;
    const { icon, text } = lines[tip as keyof typeof lines];
    return (
      <InfoRow key={tip} icon={icon} colour="ink">
        {t(text)}
      </InfoRow>
    );
  });
}

const advice = {
  meeting: {
    title: "chats.trade.safety.title",
    tips: [
      { icon: "map", text: "chats.trade.safety.tip1" },
      { icon: "cash", text: "chats.trade.safety.tip2" },
      { icon: "people", text: "chats.trade.safety.tip3" },
    ],
  },
  remote: {
    title: "newOffer.whereHow.remoteSafety.title",
    tips: [
      { icon: "people", text: "newOffer.whereHow.remoteSafety.rule1" },
      { icon: "time", text: "newOffer.whereHow.remoteSafety.rule2" },
      { icon: "alert", text: "newOffer.whereHow.remoteSafety.rule3" },
    ],
  },
} as const satisfies Partial<
  Record<
    SafetyTip,
    { readonly title: TextKey; readonly tips: readonly { readonly icon: IconName; readonly text: TextKey }[] }
  >
>;

const kindOf = (tips: readonly SafetyTip[]) => (tips.includes("remote") ? "remote" : "meeting");

/** "Safety tips for meeting", or the rules for a remote trade. */
export const safetyTitle = (tips: readonly SafetyTip[]) => advice[kindOf(tips)].title;

export function SafetySheet({
  tips,
  open,
  onClose,
}: {
  readonly tips: readonly SafetyTip[];
  readonly open: boolean;
  readonly onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <Sheet open={open} onClose={onClose} title={t(safetyTitle(tips))}>
      {advice[kindOf(tips)].tips.map(({ icon, text }) => (
        <InfoRow key={text} icon={icon} colour="ink">
          {t(text)}
        </InfoRow>
      ))}
      <SafetyLines tips={tips} />
    </Sheet>
  );
}
