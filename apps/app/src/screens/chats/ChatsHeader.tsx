import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { MyPicture } from "@/shell/MyPicture";
import { SearchField } from "@/ui/Field";
import { MainHeader } from "@/ui/Header";
import { SearchHeader } from "@/ui/SearchHeader";
import { space, useRoom } from "@/ui/theme";

/** On a phone the search takes the place of the title, on a wide screen it always stands below. */
export function ChatsHeader({
  canSearch,
  search,
  onSearch,
}: {
  readonly canSearch: boolean;
  readonly search: string;
  readonly onSearch: (search: string) => void;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const { isWide, hasRail } = useRoom();
  const [isSearching, setIsSearching] = useState(false);
  const stop = () => {
    onSearch("");
    setIsSearching(false);
  };
  if (!isWide && (isSearching || search !== ""))
    return <SearchHeader label={t("chats.searchPlaceholder")} value={search} onChange={onSearch} onClose={stop} />;
  return (
    <>
      <MainHeader
        tabs={[{ label: t("chats.title"), chosen: true, onPress: stop }]}
        onSearch={canSearch && !isWide ? () => setIsSearching(true) : undefined}
        me={hasRail ? undefined : { picture: <MyPicture />, onPress: () => router.push("/account") }}
      />
      {canSearch && isWide && (
        <View style={styles.search}>
          <SearchField
            label={t("chats.searchPlaceholder")}
            clearLabel={t("common.a11y.clearSearch")}
            value={search}
            onChange={onSearch}
          />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  search: { paddingHorizontal: space.margin, paddingBottom: 8 },
});
