import { useRef } from "react";
import { StyleSheet, type TextInputInstance } from "react-native";
import { useI18n } from "@/i18n";
import { MAX_DESCRIPTION, MAX_TITLE } from "@/model";
import { Field } from "@/ui/Field";
import { Joined } from "@/ui/Joined";
import { ErrorLine } from "@/ui/Notes";
import { Text } from "@/ui/Text";
import { PhotoGrid } from "./PhotoGrid";
import type { StepProps } from "./step";

/** The number is news only when it gets tight. */
const SHOWN_FROM = 0.8;

export function WordsStep({ id, draft: { type, title, text, photos }, change, problems }: StepProps) {
  const { t } = useI18n();
  const details = useRef<TextInputInstance>(null);
  const isBitcoin = type === "bitcoin";
  const isMissing = problems.some(({ reason }) => reason === "no text");
  const forbidden = problems.find((problem) => problem.reason === "forbidden");
  return (
    <>
      {isBitcoin && (
        <Text variant="large" colour="ink2" style={styles.optional}>
          {t("newOffer.details.bitcoinHint")}
        </Text>
      )}
      <Joined>
        {!isBitcoin && (
          <Field
            label={t("newOffer.details.titleLabel")}
            placeholder={t("newOffer.details.titlePlaceholder")}
            value={title}
            onChange={(next) => change({ title: next })}
            invalid={isMissing || title.length > MAX_TITLE}
            autoCapitalize="sentences"
            enterKeyHint="next"
            submitBehavior="submit"
            onSubmitEditing={() => details.current?.focus()}
          />
        )}
        <Field
          label={t("newOffer.details.textLabel")}
          placeholder={t("newOffer.details.textPlaceholder")}
          value={text}
          onChange={(next) => change({ text: next })}
          invalid={isMissing || text.length > MAX_DESCRIPTION}
          ref={details}
          multiline
          minLines={3}
        />
      </Joined>
      <Count used={title.length} max={MAX_TITLE} />
      <Count used={text.length} max={MAX_DESCRIPTION} />
      {isMissing && <ErrorLine>{t("newOffer.details.missingTextError")}</ErrorLine>}
      {forbidden && <ErrorLine>{t("newOffer.details.forbiddenWordError", { word: forbidden.word })}</ErrorLine>}
      <PhotoGrid draftId={id} photos={photos} hasFailed={photos.some(({ state }) => state === "failed")} />
    </>
  );
}

function Count({ used, max }: { readonly used: number; readonly max: number }) {
  const { t, format } = useI18n();
  if (used < max * SHOWN_FROM) return null;
  return (
    <Text variant="meta" strong={used > max} colour={used > max ? "bad" : "ink2"} style={styles.count}>
      {t("newOffer.details.charCount", { used: format.number(used), max: format.number(max) })}
    </Text>
  );
}

const styles = StyleSheet.create({
  optional: { paddingHorizontal: 4, paddingBottom: 12 },
  count: { textAlign: "right", paddingTop: 6, paddingHorizontal: 4 },
});
