import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model } from "@/model";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { BackHeader } from "@/ui/Header";
import { Icon } from "@/ui/Icon";
import { ErrorLine, InfoRow, Intro, SectionHeading } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";
import { Sheet } from "@/ui/sheet";
import { Text } from "@/ui/Text";
import { radius, useColours, useRoom } from "@/ui/theme";
import { Tile } from "@/ui/Tile";
import { Columns, TWO_COLUMNS } from "../parts/Columns";
import { pickContactsFile, useDroppedFile } from "../parts/contactsFile";

function ExportHelp({ open, onClose }: { readonly open: boolean; readonly onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Sheet open={open} onClose={onClose} title={t("bringPeople.contacts.web.howToExport")}>
      <View style={styles.help}>
        <InfoRow icon="phone" title="iPhone" colour="ink">
          {t("bringPeople.contacts.web.howIphone")}
        </InfoRow>
        <InfoRow icon="phone" title="Android" colour="ink">
          {t("bringPeople.contacts.web.howAndroid")}
        </InfoRow>
        <InfoRow icon="alert" colour="ink">
          {t("bringPeople.contacts.web.howMove")}
        </InfoRow>
      </View>
    </Sheet>
  );
}

/** For a browser, which has no address book: a file, or numbers typed by hand. */
export function AddContacts({ onBack, onAdded }: { readonly onBack: () => void; readonly onAdded: () => void }) {
  const { t } = useI18n();
  const colours = useColours();
  const { isWide } = useRoom();
  const [numbers, setNumbers] = useState("");
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [numbersProblem, setNumbersProblem] = useState<string | null>(null);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const read = async (vcf: string) => {
    const outcome = await model.phone.importContacts(vcf);
    if (outcome.ok) return onAdded();
    setFileProblem(
      {
        "no numbers": t("bringPeople.contacts.noneFound.title"),
        "unreadable file": t("bringPeople.contacts.web.invalidFile"),
        offline: t("everywhere.errors.network"),
      }[outcome.reason],
    );
  };
  const isOver = useDroppedFile(read);
  const pick = async () => {
    const vcf = await pickContactsFile();
    if (vcf !== null) await read(vcf);
  };
  const submit = async () => {
    const outcome = await model.phone.typeContacts(numbers);
    if (outcome.ok) return onAdded();
    setNumbersProblem(
      outcome.reason === "offline"
        ? t("everywhere.errors.network")
        : t("bringPeople.contacts.web.invalidNumbers", { numbers: outcome.numbers.join(", ") }),
    );
  };

  return (
    <Screen maxWidth={TWO_COLUMNS} header={<BackHeader onBack={onBack} />}>
      <Intro title={t("bringPeople.contacts.web.title")}>
        {t(isWide ? "bringPeople.contacts.web.bodySideBySide" : "bringPeople.contacts.web.body")}
      </Intro>
      <Columns>
        <Tile
          style={[
            styles.file,
            isWide && styles.tallFile,
            isOver && { backgroundColor: colours.soft, borderColor: colours.ink },
          ]}
        >
          {isWide && (
            <>
              <Icon name="doc" size={44} />
              <Text variant="price" centred>
                {t("bringPeople.contacts.web.dropTitle")}
              </Text>
            </>
          )}
          <Button
            small={isWide}
            kind={isWide ? "raised" : "main"}
            label={t("bringPeople.contacts.web.pickFile")}
            onPress={pick}
            style={!isWide && styles.stretched}
          />
          <Text variant="meta" colour="ink2" centred>
            {t("bringPeople.contacts.web.staysLocal")}
          </Text>
          <Button
            small
            kind="text"
            label={t("bringPeople.contacts.web.howToExport")}
            onPress={() => setIsHelpOpen(true)}
          />
          {fileProblem && <ErrorLine>{fileProblem}</ErrorLine>}
        </Tile>
        <View>
          <SectionHeading>{t("bringPeople.contacts.web.manualHeading")}</SectionHeading>
          <Field
            label={t("bringPeople.contacts.web.manualLabel")}
            value={numbers}
            placeholder={t("bringPeople.contacts.web.manualPlaceholder")}
            multiline
            minLines={isWide ? 8 : 4}
            autoComplete="off"
            autoCorrect={false}
            invalid={numbersProblem !== null}
            onChange={(text) => {
              setNumbers(text);
              setNumbersProblem(null);
            }}
          />
          {numbersProblem && <ErrorLine>{numbersProblem}</ErrorLine>}
          <Text variant="meta" colour="ink2" style={styles.helper}>
            {t("bringPeople.contacts.web.manualHelper")}
          </Text>
          <Button
            kind={isWide || numbers.trim() !== "" ? "main" : "quiet"}
            label={t("bringPeople.contacts.web.submit")}
            disabled={numbers.trim() === ""}
            onPress={submit}
          />
        </View>
      </Columns>
      <ExportHelp open={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  file: {
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 14,
    borderWidth: 2,
    borderColor: "transparent",
  },
  tallFile: { flexGrow: 1, minHeight: 320, borderRadius: radius.art, gap: 14 },
  stretched: { alignSelf: "stretch" },
  helper: { paddingHorizontal: 4, paddingTop: 10, paddingBottom: 12 },
  help: { paddingBottom: 12 },
});
