import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Text } from "@/ui/Text";
import { useColours } from "@/ui/theme";

/** A spinner, with words when it can take longer than a moment. */
export function Waiting({ children }: { readonly children?: string }) {
  const { ink2 } = useColours();
  return (
    <View role="status" aria-busy style={styles.waiting}>
      <ActivityIndicator color={ink2} />
      {children !== undefined && <Text colour="ink2">{children}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  waiting: { minHeight: 120, alignItems: "center", justifyContent: "center", gap: 12 },
});
