import { useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { MyPicture } from "@/shell/MyPicture";
import { SearchField } from "@/ui/Field";
import { MainHeader } from "@/ui/Header";
import { SearchHeader } from "@/ui/SearchHeader";
import { space, useRoom } from "@/ui/theme";

/**
 * The top of Market and of My offers. On a phone the search takes the place of the tabs, on a wide screen it always
 * stands below them.
 */
export function MarketHeader({
  list,
  search,
  onSearch,
  tool,
}: {
  readonly list: "market" | "my-offers";
  readonly search: string;
  readonly onSearch: (search: string) => void;
  /** Next to the search on a wide screen. */
  readonly tool?: ReactNode;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const { hasRail } = useRoom();
  const [isSearching, setIsSearching] = useState(false);
  const tabs = [
    { label: t("market.segments.market"), chosen: list === "market", onPress: () => router.navigate("/market") },
    {
      label: t("market.segments.myOffers"),
      chosen: list === "my-offers",
      onPress: () => router.navigate("/my-offers"),
    },
  ];

  if (hasRail)
    return (
      <>
        <MainHeader tabs={tabs} />
        <View style={styles.search}>
          <View style={styles.field}>
            <SearchField
              label={t("market.searchPlaceholder")}
              clearLabel={t("common.a11y.clearSearch")}
              value={search}
              onChange={onSearch}
            />
          </View>
          {tool}
        </View>
      </>
    );
  if (isSearching || search !== "")
    return (
      <SearchHeader
        label={t("market.searchPlaceholder")}
        value={search}
        onChange={onSearch}
        onClose={() => {
          onSearch("");
          setIsSearching(false);
        }}
      />
    );
  return (
    <MainHeader
      tabs={tabs}
      onSearch={() => setIsSearching(true)}
      me={{ picture: <MyPicture />, onPress: () => router.push("/account") }}
    />
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: space.margin,
    paddingBottom: 8,
  },
  field: { flex: 1 },
});
