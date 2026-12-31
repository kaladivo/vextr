import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { type I18n, useI18n } from "@/i18n";
import { priceWords } from "@/i18n/words";
import { type Id, model, type OfferSummary, type Photo, REPORT_REASONS, type ReportReason, useReportReach } from "@/model";
import { Button } from "@/ui/Button";
import { Joined } from "@/ui/Joined";
import { InfoRow } from "@/ui/Notes";
import { RadioRow } from "@/ui/Row";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { Text } from "@/ui/Text";
import { ContactRow, writeMail } from "./Contact";
import { type Reported, reportMail } from "./reportMail";

export const reportedOffer = (i18n: I18n, { title, price, text }: OfferSummary, photos: readonly Photo[]): Reported => ({
  type: "offer",
  title: [title, priceWords(i18n, price)].filter(Boolean).join(" · "),
  text,
  photos: photos.flatMap(model.photos.addressesOf),
});

type Actions = {
  readonly onReport: (reason: ReportReason) => void;
  readonly onUndo: () => void;
  /** After "Done", when the sheet is away. */
  readonly onDone?: () => void;
};

/** The reasons, and after the report a way to write to the people who run Vextr. */
export function ReportSheet({
  open,
  onClose,
  title,
  offerId,
  reported,
  ...actions
}: Actions & {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: string;
  /** Null for somebody who asked about an offer of mine, so there is no offer to hide. */
  readonly offerId: Id | null;
  readonly reported: Reported;
}) {
  const { t } = useI18n();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [isDone, setIsDone] = useState(false);
  const shared = {
    open,
    onClose: () => {
      setReason(null);
      setIsDone(false);
      onClose();
    },
    width: 480,
  };

  if (isDone && reason)
    return (
      <Sheet
        {...shared}
        title={t("report.done.title")}
        intro={t(offerId ? "report.done.bodyOffer" : "report.done.bodyPerson")}
        footer={<DoneButtons {...actions} onWrite={() => writeMail(reportMail(t, reason, reported))} />}
      >
        {reason === "child" && (
          <View style={styles.danger}>
            <InfoRow icon="alert" colour="warn">
              {t("report.done.childDanger")}
            </InfoRow>
          </View>
        )}
        <Joined>
          <ContactRow />
        </Joined>
      </Sheet>
    );
  return (
    <Sheet
      {...shared}
      title={title}
      footer={
        <ReportButtons
          canReport={reason !== null}
          onReport={() => {
            if (reason) actions.onReport(reason);
            setIsDone(true);
          }}
        />
      }
    >
      <View role="radiogroup" aria-label={title}>
        <Joined>
          {REPORT_REASONS.map((name) => (
            <RadioRow
              key={name}
              title={t(`report.reasons.${name}`)}
              chosen={name === reason}
              onChoose={() => setReason(name)}
            />
          ))}
        </Joined>
      </View>
      <Text variant="meta" colour="ink2" style={styles.note}>
        {offerId ? <WhatHappens offerId={offerId} /> : t("report.whatHappensToPerson")}
      </Text>
    </Sheet>
  );
}

const reaches = { others: "others", nobody: "nobody", "no number": "noNumber", "number used": "numberUsed" } as const;

function WhatHappens({ offerId }: { readonly offerId: Id }) {
  return useI18n().t(`report.whatHappens.${reaches[useReportReach(offerId)]}`);
}

function ReportButtons({ canReport, onReport }: { readonly canReport: boolean; readonly onReport: () => void }) {
  const { t } = useI18n();
  const close = useCloseSheet();
  return (
    <>
      <Button kind="quiet" danger label={t("report.submit")} disabled={!canReport} onPress={onReport} />
      <Button kind="text" label={t("common.actions.cancel")} onPress={() => close()} />
    </>
  );
}

function DoneButtons({ onWrite, onUndo, onDone }: Omit<Actions, "onReport"> & { readonly onWrite: () => void }) {
  const { t } = useI18n();
  const close = useCloseSheet();
  return (
    <>
      <Button label={t("report.done.writeUs")} onPress={onWrite} />
      <Button kind="quiet" label={t("common.actions.done")} onPress={() => close(onDone)} style={styles.done} />
      <Button kind="text" label={t("market.card.undo")} onPress={() => close(onUndo)} />
    </>
  );
}

const styles = StyleSheet.create({
  danger: { paddingBottom: 14 },
  note: { paddingHorizontal: 4, paddingTop: 12 },
  done: { marginTop: 8 },
});
