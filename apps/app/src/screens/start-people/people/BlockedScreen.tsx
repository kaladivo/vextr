import { StyleSheet } from "react-native";
import { useI18n } from "@/i18n";
import { model, useBlocked } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Joined } from "@/ui/Joined";
import { Initials } from "@/ui/Photo";
import { Row, RowText } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";

export function BlockedScreen() {
  const { t } = useI18n();
  const goBack = useGoBack("/people");
  const blocked = useBlocked();
  return (
    <Screen header={<BackHeader title={t("people.blocked.heading")} onBack={goBack} />}>
      <Text colour="ink2" style={styles.note}>
        {t(blocked.length > 0 ? "people.blocked.note" : "people.blocked.empty")}
      </Text>
      <Joined>
        {blocked.map(({ id, name }) => (
          <Row
            key={id}
            leading={<Initials name={name} size={40} />}
            trailing={
              <Button
                kind="raised"
                small
                label={t("people.blocked.unblock")}
                spokenLabel={`${t("people.blocked.unblock")}, ${name}`}
                onPress={() => model.people.unblock(id)}
              />
            }
          >
            <RowText title={name} />
          </Row>
        ))}
      </Joined>
    </Screen>
  );
}

const styles = StyleSheet.create({ note: { paddingHorizontal: 4, paddingBottom: 12 } });
