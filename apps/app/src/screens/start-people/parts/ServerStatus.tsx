import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import type { ServerRow } from "@/model";
import { StatusDot } from "@/ui/Notes";
import { Text } from "@/ui/Text";

const colours = { connected: "ok", connecting: "warn", unreachable: "bad", error: "bad" } as const;
const words = {
  connected: "account.network.status.connected",
  connecting: "account.network.status.connecting",
  unreachable: "account.network.status.offline",
  error: "account.network.status.error",
} as const;

/** The state of a server in words, with a dot of the same meaning. */
export const useServerStatusWords = () => {
  const { t } = useI18n();
  return ({ status, recommended = false }: Pick<ServerRow, "status"> & { readonly recommended?: boolean }) =>
    [t(words[status]), recommended && t("account.network.recommendedTag")].filter(Boolean).join(" · ");
};

export function ServerStatus(server: Pick<ServerRow, "status"> & { readonly recommended?: boolean }) {
  const statusWords = useServerStatusWords();
  return (
    <View style={styles.line}>
      <StatusDot colour={colours[server.status]} />
      <Text variant="meta" colour="ink2" style={styles.text}>
        {statusWords(server)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: 6 },
  text: { flexShrink: 1 },
});
