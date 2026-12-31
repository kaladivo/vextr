import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { bitcoinQuestions, languageWords, paymentWords } from "@/i18n/words";
import { type Area, DISTANCES, type DraftProblem, type Language, MAX_AREAS, moneyOf, networksOf, type Payment, PAYMENTS } from "@/model";
import { ChoiceRows } from "@/screens/shared/ChoiceRows";
import { PlaceField } from "@/screens/shared/PlaceField";
import { Button } from "@/ui/Button";
import { Chip, ChipWrap } from "@/ui/Chip";
import { IconButton } from "@/ui/IconButton";
import { Icon } from "@/ui/Icon";
import { Joined } from "@/ui/Joined";
import { ErrorLine, InfoRow, SectionHeading } from "@/ui/Notes";
import { Row, RowText } from "@/ui/Row";
import { Text } from "@/ui/Text";
import type { StepProps } from "./step";

const languages: readonly Language[] = ["cs", "sk", "en", "other"];
const [NEAREST] = DISTANCES;

const errorKeys = {
  "no mode": "newOffer.whereHow.errors.selectMode",
  "no area": "newOffer.whereHow.errors.selectArea",
  "no payment": "newOffer.whereHow.errors.selectPayment",
  "no network": "newOffer.whereHow.errors.selectNetwork",
} as const;

/** Adds or removes, and keeps the order of `all`. */
const toggled = <Value,>(all: readonly Value[], chosen: readonly Value[], value: Value) =>
  all.filter((item) => (item === value ? !chosen.includes(value) : chosen.includes(item)));

export function WhereStep({ draft, change, problems }: StepProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const { inPerson, remote, areas, payments, languages: spoken, type, price } = draft;
  const isFree = type !== "bitcoin" && price.mode === "free";
  const questions = type === "bitcoin" && bitcoinQuestions(i18n, { pays: draft.side === "buy", currency: price.currency });
  const paymentChips = (heading: string, options: readonly Payment[]) => (
    <>
      <SectionHeading>{heading}</SectionHeading>
      <ChipWrap label={heading}>
        {options.map((payment) => (
          <Chip
            key={payment}
            label={paymentWords(i18n, [payment])}
            chosen={payments.includes(payment)}
            onPress={() => change({ payments: toggled(PAYMENTS, payments, payment) })}
          />
        ))}
      </ChipWrap>
    </>
  );
  return (
    <>
      <ChipWrap label={t("newOffer.whereHow.question")}>
        <Chip label={t("common.delivery.inPerson")} chosen={inPerson} onPress={() => change({ inPerson: !inPerson })} />
        <Chip label={t("common.delivery.remote")} chosen={remote} onPress={() => change({ remote: !remote })} />
      </ChipWrap>
      <Problem problems={problems} reason="no mode" />
      {remote && <RemoteRules />}
      {inPerson && (
        <>
          <Areas areas={areas} onChange={(next) => change({ areas: next })} />
          <Problem problems={problems} reason="no area" />
        </>
      )}
      {!isFree && (
        <>
          {paymentChips(
            questions ? questions.money : t("newOffer.whereHow.paymentHeading"),
            moneyOf({ type, payments: PAYMENTS }),
          )}
          <Problem problems={problems} reason="no payment" />
          {questions && paymentChips(questions.network, networksOf({ type, payments: PAYMENTS }))}
          <Problem problems={problems} reason="no network" />
        </>
      )}
      <SectionHeading>{t("newOffer.whereHow.languagesHeading")}</SectionHeading>
      <ChipWrap label={t("newOffer.whereHow.languagesHeading")}>
        {languages.map((language) => (
          <Chip
            key={language}
            label={languageWords(i18n, [language])}
            chosen={spoken.includes(language)}
            onPress={() => change({ languages: toggled(languages, spoken, language) })}
          />
        ))}
      </ChipWrap>
    </>
  );
}

function Problem({
  problems,
  reason,
}: {
  readonly problems: readonly DraftProblem[];
  readonly reason: keyof typeof errorKeys;
}) {
  const { t } = useI18n();
  return problems.some((problem) => problem.reason === reason) && <ErrorLine>{t(errorKeys[reason])}</ErrorLine>;
}

function RemoteRules() {
  const { t } = useI18n();
  return (
    <View style={styles.rules}>
      <InfoRow icon="alert" colour="ink" title={t("newOffer.whereHow.remoteSafety.title")}>
        {(["rule1", "rule2", "rule3"] as const).map((rule) => t(`newOffer.whereHow.remoteSafety.${rule}`)).join(" ")}
      </InfoRow>
    </View>
  );
}

function Areas({
  areas,
  onChange,
}: {
  readonly areas: readonly Area[];
  readonly onChange: (areas: readonly Area[]) => void;
}) {
  const { t } = useI18n();
  const [isAdding, setIsAdding] = useState(false);
  const within = (km: number) => t("newOffer.whereHow.radiusLabel", { km });
  const showsField = areas.length === 0 || isAdding;
  return (
    <View>
      <SectionHeading>{t("newOffer.whereHow.areasHeading")}</SectionHeading>
      <View style={styles.areas}>
        {areas.map((area) => (
          <Joined key={area.cell}>
            <Row
              compact
              leading={<Icon name="pin" size={20} colour="ink2" />}
              trailing={
                <IconButton
                  icon="close"
                  size={18}
                  colour="ink2"
                  label={`${t("common.actions.delete")}, ${area.name}`}
                  onPress={() => onChange(areas.filter((other) => other !== area))}
                />
              }
            >
              <RowText title={area.name} />
            </Row>
            <ChoiceRows
              label={within(area.distance)}
              choices={DISTANCES.map((value) => ({ value, label: within(value) }))}
              chosen={area.distance}
              onChoose={(distance) => onChange(areas.map((other) => (other === area ? { ...area, distance } : other)))}
            />
          </Joined>
        ))}
        {showsField && areas.length < MAX_AREAS && (
          <PlaceField
            label={t("newOffer.whereHow.areaPlaceholder")}
            autoFocus={isAdding}
            onChoose={({ name, cell }) => {
              setIsAdding(false);
              if (areas.some((area) => area.cell === cell)) return;
              onChange([...areas, { name, cell, distance: areas.at(-1)?.distance ?? NEAREST }]);
            }}
            onClear={() => setIsAdding(false)}
          />
        )}
        {!showsField && areas.length < MAX_AREAS && (
          <Button
            kind="quiet"
            small
            icon="plus"
            label={t("newOffer.whereHow.addArea")}
            onPress={() => setIsAdding(true)}
            style={styles.add}
          />
        )}
      </View>
      <Text variant="meta" colour="ink2" style={styles.helper}>
        {t(areas.length < MAX_AREAS ? "newOffer.whereHow.areaHelper" : "newOffer.whereHow.maxAreas")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  rules: { paddingBottom: 4 },
  areas: { gap: 8 },
  add: { alignSelf: "flex-start" },
  helper: { paddingTop: 8, paddingHorizontal: 4 },
});
