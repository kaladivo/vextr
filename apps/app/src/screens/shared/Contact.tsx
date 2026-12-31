import { Linking, Platform } from "react-native";
import { useI18n } from "@/i18n";
import { useShare } from "@/screens/start-people/parts/share";
import { Button } from "@/ui/Button";
import { Row } from "@/ui/Row";
import { Text } from "@/ui/Text";
import { type Mail, mailLink } from "./reportMail";

export const CONTACT = "info@vextr.app";

/** Without a mail account nothing opens, so `ContactRow` always stands near the button. */
export const writeMail = (mail?: Mail) => {
  const link = mailLink(CONTACT, mail);
  if (Platform.OS === "web") location.assign(link);
  else void Linking.openURL(link).catch(() => {});
};

/** The address, to copy it into any other app. */
export function ContactRow() {
  const { t } = useI18n();
  const { copied, copy } = useShare();
  return (
    <Row
      trailing={
        <Button
          kind="raised"
          small
          {...(copied && { icon: "check" })}
          label={t(copied ? "common.actions.copied" : "common.actions.copy")}
          spokenLabel={copied ? t("common.actions.copied") : `${t("common.actions.copy")}, ${CONTACT}`}
          onPress={() => void copy(CONTACT)}
        />
      }
    >
      <Text variant="large" strong selectable>
        {CONTACT}
      </Text>
    </Row>
  );
}
