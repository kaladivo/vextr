import { useRouter } from "expo-router";
import { useState } from "react";
import { useI18n } from "@/i18n";
import { model } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { InfoRow } from "@/ui/Notes";
import { Row } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";
import { NotReady } from "../parts/NotReady";
import { ServerStatus } from "../parts/ServerStatus";
import { isServerKind, kinds, useServer } from "./serverKinds";

export function ServerScreen({ kind, address }: { readonly kind: string; readonly address: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const goBack = useGoBack("/account/network");
  const server = useServer(kind, address);
  const [isRemoving, setIsRemoving] = useState(false);
  if (!server || !isServerKind(kind)) return <NotReady state="gone" list="/account/network" />;

  const remove = () => {
    if (kind === "directories") router.push({ pathname: "/account/network/directories", params: { remove: address } });
    else setIsRemoving(true);
  };
  return (
    <Screen
      header={<BackHeader title={t(kinds[kind].heading)} onBack={goBack} />}
      footer={server.canRemove && <Button kind="quiet" danger label={t("account.network.remove")} onPress={remove} />}
    >
      <Row>
        <Text variant="large" strong selectable>
          {address}
        </Text>
        <ServerStatus {...server} />
      </Row>
      <InfoRow icon="server">{t(kinds[kind].helper)}</InfoRow>
      {kind === "directories" && <InfoRow icon="people">{t("account.network.directoriesInfo.matchingNotice")}</InfoRow>}
      <ConfirmSheet
        open={isRemoving}
        onClose={() => setIsRemoving(false)}
        title={t("account.network.removeConfirm.title", { address: server.name })}
        body={t("account.network.removeConfirm.body")}
        confirm={t("account.network.removeConfirm.confirm")}
        danger
        onConfirm={() => {
          router.dismissTo("/account/network");
          if (kind !== "directories") model.network.remove(kind, address);
        }}
      />
    </Screen>
  );
}
