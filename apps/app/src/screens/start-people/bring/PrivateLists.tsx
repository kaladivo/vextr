import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model, useLogin, usePrivateLists } from "@/model";
import { Button } from "@/ui/Button";
import { ErrorLine, InfoRow } from "@/ui/Notes";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";

/** Whether the signer opened my private lists, and the way to those that Linky keeps. */
export function PrivateLists({ isLoading = false }: { readonly isLoading?: boolean }) {
  const { t } = useI18n();
  const { access } = usePrivateLists();
  const login = useLogin();
  const hasSigner = login.state === "signed in" && login.via !== "key";
  return (
    <View aria-live="polite" style={styles.all}>
      {access === "opening" && hasSigner && <InfoRow icon="key">{t("bringPeople.nostr.follows.privateLists.opening")}</InfoRow>}
      {access === "not opened" && (
        <View style={styles.problem}>
          <View style={styles.grow}>
            <ErrorLine>{t("bringPeople.nostr.follows.privateLists.notOpened")}</ErrorLine>
          </View>
          <Button small kind="text" label={t("common.actions.retry")} onPress={model.nostr.openPrivateLists} />
        </View>
      )}
      {access === "elsewhere" && <InfoRow icon="alert" colour="warn">{t("account.me.signerElsewhere")}</InfoRow>}
      {!isLoading && <Linky />}
    </View>
  );
}

function Linky() {
  const { t } = useI18n();
  const { access, linky } = usePrivateLists();
  if (linky === "found") return access === "open" && <InfoRow icon="check">{t("bringPeople.nostr.follows.linky.found")}</InfoRow>;
  return (
    <Tile style={styles.linky}>
      <Text variant="meta" colour="ink2">
        {t("bringPeople.nostr.follows.linky.note")}
      </Text>
      {linky === "nothing found" && <Text variant="meta">{t("bringPeople.nostr.follows.linky.nothing")}</Text>}
      {linky === "no answer" && <ErrorLine>{t("bringPeople.nostr.follows.linky.noAnswer")}</ErrorLine>}
      <Button
        small
        kind="raised"
        label={t("bringPeople.nostr.follows.linky.action")}
        busy={linky === "searching"}
        onPress={model.nostr.findLinkyContacts}
      />
    </Tile>
  );
}

const styles = StyleSheet.create({
  all: { gap: 8, paddingBottom: 12 },
  problem: { flexDirection: "row", alignItems: "center", gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  linky: { padding: 16, gap: 10 },
});
