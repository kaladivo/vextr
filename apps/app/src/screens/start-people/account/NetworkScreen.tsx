import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model, SERVER_KINDS, type ServerKind, type ServerRow, useNetwork } from "@/model";
import { useDetailBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Icon } from "@/ui/Icon";
import { Joined } from "@/ui/Joined";
import { arrow, Row, RowText } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { useRoom } from "@/ui/theme";
import { TARGET, Touch } from "@/ui/Touch";
import { Columns, TWO_COLUMNS } from "../parts/Columns";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";
import { ServerStatus, useServerStatusWords } from "../parts/ServerStatus";
import { kinds } from "./serverKinds";

function Heading({ kind }: { readonly kind: ServerKind }) {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <View style={styles.heading}>
      <Text variant="large" strong role="heading" style={styles.grow}>
        {t(kinds[kind].heading)}
      </Text>
      <Touch
        aria-label={t("account.network.addModal.title", { kind: t(kinds[kind].one) })}
        onPress={() => router.push({ pathname: "/account/network/add", params: { kind } })}
        style={styles.add}
      >
        <Icon name="plus" size={16} />
        <Text strong>{t("account.network.add")}</Text>
      </Touch>
    </View>
  );
}

function Server({ kind, server }: { readonly kind: ServerKind; readonly server: ServerRow }) {
  const router = useRouter();
  const statusWords = useServerStatusWords();
  const { address, name } = server;
  return (
    <Row
      onPress={() => router.push({ pathname: "/account/network/server", params: { kind, address } })}
      trailing={arrow}
      aria-label={`${name}, ${statusWords(server)}`}
    >
      <Text strong>{name}</Text>
      <ServerStatus {...server} />
    </Row>
  );
}

function Servers({ kind, servers }: { readonly kind: ServerKind; readonly servers: readonly ServerRow[] }) {
  const { t } = useI18n();
  return (
    <View>
      <Heading kind={kind} />
      {servers.length > 0 ? (
        <Joined>
          {servers.map((server) => (
            <Server key={server.address} kind={kind} server={server} />
          ))}
        </Joined>
      ) : (
        <Text variant="meta" colour="ink2" style={styles.note}>
          {t(kinds[kind].helper)}
        </Text>
      )}
    </View>
  );
}

/** There is one, and it cannot be changed. */
function Verifier() {
  const { t } = useI18n();
  const { verifier } = useNetwork();
  return (
    <View>
      <View style={styles.heading}>
        <Text variant="large" strong role="heading" style={styles.grow}>
          {t("account.network.verifier")}
        </Text>
      </View>
      <Text variant="meta" colour="ink2" style={styles.note}>
        {t("account.network.verifierHelper")}
      </Text>
      <Joined>
        <Row>
          <Text strong>{verifier.name}</Text>
          <ServerStatus {...verifier} />
        </Row>
      </Joined>
    </View>
  );
}

function Directories() {
  const { t } = useI18n();
  const router = useRouter();
  const { servers, hasOneOperator } = useNetwork();
  return (
    <View>
      <Heading kind="directories" />
      <Text variant="meta" colour="ink2" style={styles.note}>
        {t("account.network.directoriesInfo.matchingNotice")}
      </Text>
      <Joined>
        {servers.directories.map((server) => (
          <Server key={server.address} kind="directories" server={server} />
        ))}
        {hasOneOperator && (
          <Row compact onPress={() => router.push("/account/network/operator")} trailing={arrow}>
            <RowText title={t("account.network.operatorSees")} large={false} />
          </Row>
        )}
      </Joined>
    </View>
  );
}

const useReset = () => {
  const router = useRouter();
  return async () => {
    for (const kind of SERVER_KINDS) if (kind !== "directories") model.network.reset(kind);
    const plan = await model.network.planDirectories("reset");
    const isSame = plan.ok && plan.value.rows.every(({ change }) => change === "stays");
    // Everyone has to be looked up again, so the directories ask once more.
    if (!isSame) router.push("/account/network/directories");
  };
};

export function NetworkScreen() {
  const { t } = useI18n();
  const goBack = useDetailBack("/account");
  const { isWide } = useRoom();
  const { servers } = useNetwork();
  const reset = useReset();
  const [isResetting, setIsResetting] = useState(false);
  const resetButton = (
    <Button
      kind="quiet"
      small={isWide}
      label={t("account.network.resetRecommended")}
      style={isWide && styles.inHeader}
      onPress={() => setIsResetting(true)}
    />
  );
  return (
    <>
      <Screen
        maxWidth={TWO_COLUMNS}
        header={
          <BackHeader title={t("account.network.title")} onBack={goBack} action={isWide ? resetButton : undefined} />
        }
      >
        <Text colour="ink2" style={styles.intro}>
          {t("account.network.intro")}
        </Text>
        <Verifier />
        <Directories />
        {isWide ? (
          <Columns>
            <>
              <Servers kind="relays" servers={servers.relays} />
              <Servers kind="photos" servers={servers.photos} />
            </>
            <>
              <Servers kind="sync" servers={servers.sync} />
              <Servers kind="prices" servers={servers.prices} />
            </>
          </Columns>
        ) : (
          (["relays", "sync", "photos", "prices"] as const).map((kind) => (
            <Servers key={kind} kind={kind} servers={servers[kind]} />
          ))
        )}
        {!isWide && <View style={styles.reset}>{resetButton}</View>}
      </Screen>
      <ConfirmSheet
        open={isResetting}
        onClose={() => setIsResetting(false)}
        title={t("account.network.resetConfirm.title")}
        body={t("account.network.resetConfirm.body")}
        confirm={t("account.network.resetConfirm.confirm")}
        danger
        onConfirm={() => void reset()}
      />
    </>
  );
}

const styles = StyleSheet.create({
  // The header leaves room for icons that end at the margin.
  inHeader: { marginRight: 8 },
  grow: { flex: 1, minWidth: 0 },
  intro: { paddingHorizontal: 4 },
  heading: { minHeight: TARGET + 12, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 4, paddingTop: 12 },
  add: { minHeight: TARGET, flexDirection: "row", alignItems: "center", gap: 4 },
  note: { paddingHorizontal: 4, paddingBottom: 8, marginTop: -6 },
  reset: { paddingTop: 16 },
});
