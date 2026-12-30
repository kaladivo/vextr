import { useRouter } from "expo-router";
import { View } from "react-native";
import { useI18n } from "@/i18n";
import type { Id } from "@/model";
import { Button } from "@/ui/Button";
import { ErrorLine, Note } from "@/ui/Notes";
import { RequestField } from "./RequestField";
import { useRequest } from "./request";

/** In the place of the button when the offer stays readable next to it. */
export function RequestBox({ offerId }: { readonly offerId: Id }) {
  const { t } = useI18n();
  const router = useRouter();
  const { text, problem, change, send } = useRequest(offerId);
  const sendNow = () => send((chatId) => router.push({ pathname: "/chat/[id]", params: { id: chatId } }));
  return (
    <View>
      <RequestField value={text} onChange={change} onSend={sendNow} invalid={problem !== null} />
      {problem && <ErrorLine>{problem}</ErrorLine>}
      <Button label={t("offerDetail.footer.sendRequest")} onPress={sendNow} style={{ marginTop: 10 }} />
      <Note>{t("offerDetail.footer.whatTheySee")}</Note>
    </View>
  );
}
