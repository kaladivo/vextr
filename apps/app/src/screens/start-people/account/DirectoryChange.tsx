import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type AddProblem, type DirectoryChange, model } from "@/model";
import { Button } from "@/ui/Button";
import { Icon } from "@/ui/Icon";
import { Joined } from "@/ui/Joined";
import { Note } from "@/ui/Notes";
import { Row } from "@/ui/Row";
import { useCloseSheet } from "@/ui/sheet";
import { Text } from "@/ui/Text";
import { Spread } from "../parts/Spread";

const looks = {
  stays: { icon: "check", colour: "ink2", text: "account.network.change.stays" },
  added: { icon: "plus", colour: "ok", text: "account.network.change.added" },
  removed: { icon: "close", colour: "bad", text: "account.network.change.removed" },
} as const;

/** The new list before it is used. */
export function DirectoryChangeRows({ change: { rows, relays } }: { readonly change: DirectoryChange }) {
  const { t } = useI18n();
  return (
    <View style={styles.rows}>
      <Joined>
        {rows.map(({ address, name, change }) => {
          const { icon, colour, text } = looks[change];
          return (
            <Row key={address} compact>
              <Spread>
                <Text strong={change !== "removed"} colour={change === "removed" ? "ink2" : "ink"}>
                  {name}
                </Text>
                <View style={styles.change}>
                  <Icon name={icon} size={16} colour={colour} />
                  <Text variant="meta" strong colour={colour}>
                    {t(text)}
                  </Text>
                </View>
              </Spread>
            </Row>
          );
        })}
      </Joined>
      {relays.length > 0 && (
        <Note>{t("account.network.directoriesInfo.relaysNotice", { relays: relays.join(", ") })}</Note>
      )}
    </View>
  );
}

export function DirectoryChangeButtons({ change }: { readonly change: DirectoryChange }) {
  const { t } = useI18n();
  const router = useRouter();
  const close = useCloseSheet();
  const apply = () =>
    close(() => {
      model.network.changeDirectories(change);
      router.push("/bring/lookup");
    });
  return (
    <>
      <Button label={t("account.network.directoriesInfo.changeConfirmButton")} onPress={apply} />
      <Button kind="text" label={t("common.actions.cancel")} onPress={() => close()} />
    </>
  );
}

export const useAddProblemWords = () => {
  const { t } = useI18n();
  return (problem: AddProblem) => {
    switch (problem) {
      case "invalid address":
        return t("account.network.addModal.invalidUrl");
      case "already added":
        return t("account.network.addModal.alreadyAdded");
      case "unreachable":
        return t("account.network.addModal.unreachable");
      case "unsupported":
        return t("account.network.addModal.unsupported");
      case "other verifier":
        return t("account.network.addModal.otherVerifier");
      case "same directory":
        return t("account.network.addModal.sameDirectory");
    }
  };
};

const styles = StyleSheet.create({
  rows: { paddingBottom: 14 },
  change: { flexDirection: "row", alignItems: "center", gap: 5 },
});
