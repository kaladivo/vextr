import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/Text";

/** A heading with paragraphs, for the pages that only explain. */
export function Article({ title, paragraphs }: { readonly title: string; readonly paragraphs: readonly string[] }) {
  return (
    <View style={styles.article}>
      <Text variant="offerTitle" role="heading">
        {title}
      </Text>
      {paragraphs.map((paragraph) => (
        <Text key={paragraph} variant="large" colour="ink2">
          {paragraph}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ article: { gap: 6, paddingHorizontal: 4, paddingBottom: 22 } });
