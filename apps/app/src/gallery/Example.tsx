import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { SectionHeading } from "@/ui/Notes";

export function Example({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <View>
      <SectionHeading>{title}</SectionHeading>
      <View style={styles.example}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({ example: { gap: 10 } });
