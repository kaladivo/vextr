import { useI18n } from "@/i18n";
import { ContactRow, writeMail } from "@/screens/shared/Contact";
import { useDetailBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Joined } from "@/ui/Joined";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";

export function ContactScreen() {
  const { t } = useI18n();
  const goBack = useDetailBack("/account");
  return (
    <Screen
      header={<BackHeader title={t("account.contact.title")} onBack={goBack} />}
      footer={<Button label={t("account.contact.openMail")} onPress={() => writeMail()} />}
    >
      <Text variant="large" colour="ink2" style={{ paddingHorizontal: 4, paddingBottom: 16 }}>
        {t("account.contact.body")}
      </Text>
      <Joined>
        <ContactRow />
      </Joined>
    </Screen>
  );
}
