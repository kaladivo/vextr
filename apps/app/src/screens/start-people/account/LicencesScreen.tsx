import { FlashList, type ListRenderItemInfo } from "@shopify/flash-list";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type About, useAbout } from "@/model";
import { useDetailBack } from "@/shell/navigation";
import { BackHeader } from "@/ui/Header";
import { arrow, Row, RowText } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { usePane } from "@/ui/theme";

type Licence = About["licences"][number];

function LicenceRow({ item: { name, licence, text } }: ListRenderItemInfo<Licence>) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Row
        background="none"
        aria-expanded={isOpen}
        aria-label={`${t("account.about.showLicence", { name })}, ${licence}`}
        onPress={() => setIsOpen(!isOpen)}
        trailing={<View style={isOpen && styles.open}>{arrow}</View>}
      >
        <RowText title={name} note={licence} large={false} />
      </Row>
      {isOpen && (
        <Text variant="meta" colour="ink2" selectable style={styles.text}>
          {text}
        </Text>
      )}
    </>
  );
}

const renderLicence = (info: ListRenderItemInfo<Licence>) => <LicenceRow key={info.item.name} {...info} />;
const nameOf = ({ name }: Licence) => name;

export function LicencesScreen() {
  const { t } = useI18n();
  const goBack = useDetailBack("/account");
  const { left, right } = usePane();
  const { licences } = useAbout();
  return (
    <Screen scrolls={false} header={<BackHeader title={t("account.about.licences")} onBack={goBack} />}>
      <FlashList
        data={licences}
        renderItem={renderLicence}
        keyExtractor={nameOf}
        contentContainerStyle={{ paddingLeft: left - 10, paddingRight: right - 10, paddingBottom: 24 }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  open: { transform: [{ rotate: "90deg" }] },
  text: { paddingHorizontal: 14, paddingBottom: 14 },
});
