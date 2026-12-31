import { Image } from "expo-image";
import type { StyleProp, ViewStyle } from "react-native";
import { StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { useColours } from "./theme";

export type PhotoSource = {
  /** Null while it loads. The blurhash shows until then. */
  readonly uri: string | null;
  readonly blurhash?: string | null;
};

/** Fills the box that `style` describes. Without a label it is decoration. */
export function Photo({
  source,
  label,
  style,
}: {
  readonly source: PhotoSource;
  readonly label?: string;
  readonly style?: StyleProp<ViewStyle>;
}) {
  const colours = useColours();
  return (
    <View
      role={label === undefined ? undefined : "img"}
      aria-label={label}
      aria-hidden={label === undefined}
      style={[styles.box, { backgroundColor: colours.raised }, style]}
    >
      <Image
        cachePolicy="memory"
        source={source.uri === null ? null : { uri: source.uri }}
        placeholder={source.blurhash ? { blurhash: source.blurhash } : null}
        placeholderContentFit="cover"
        contentFit="cover"
        transition={160}
        recyclingKey={source.uri}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

/** A person who showed their face, or you. */
export function RoundPhoto({
  source,
  size = 44,
  label,
}: {
  readonly source: PhotoSource;
  readonly size?: number;
  readonly label?: string;
}) {
  return <Photo source={source} label={label} style={{ width: size, height: size, borderRadius: size / 2 }} />;
}

const discs = ["#C9D8EA", "#EFCFC2", "#D5DDC4", "#DDD0E4", "#C2DDDA"];

const discOf = (seed: string) => {
  let sum = 0;
  for (const letter of seed) sum = (sum * 31 + (letter.codePointAt(0) ?? 0)) % 9973;
  return discs[sum % discs.length];
};

const initialsOf = (name: string) => {
  const words = name.trim().split(/\s+/);
  const letters =
    words.length > 1 ? [words[0], words.at(-1)].map((word) => [...(word ?? "")][0]) : [...(words[0] ?? "")].slice(0, 2);
  return letters.join("").toUpperCase();
};

/** A known person without a photo. The same name always has the same colour. */
export function Initials({ name, size = 44 }: { readonly name: string; readonly size?: number }) {
  const font = size * 0.34;
  return (
    <View
      aria-hidden
      style={[styles.initials, { width: size, height: size, borderRadius: size / 2, backgroundColor: discOf(name) }]}
    >
      <Text strong colour="ontag" cap={1} style={{ fontSize: font, lineHeight: font * 1.3 }}>
        {initialsOf(name)}
      </Text>
    </View>
  );
}

/** The first letter of a club on a paper colour. `seed` is its key, so everybody sees the same one, whatever they call it. */
export function ClubPicture({
  name,
  seed,
  size = 40,
}: {
  readonly name: string;
  readonly seed: string;
  readonly size?: number;
}) {
  const shape = { width: size, height: size, borderRadius: size * 0.3 };
  const font = size * 0.42;
  return (
    <View aria-hidden style={[styles.initials, shape, { backgroundColor: discOf(seed) }]}>
      <Text variant="price" colour="ontag" cap={1} style={{ fontSize: font, lineHeight: font * 1.3 }}>
        {[...name.trim()][0]?.toUpperCase() ?? ""}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: "hidden", flexShrink: 0 },
  initials: { alignItems: "center", justifyContent: "center", flexShrink: 0 },
});
