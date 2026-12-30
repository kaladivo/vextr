import { StyleSheet, View } from "react-native";
import { AvatarStack, HiddenAvatar } from "@/ui/people/HiddenPerson";
import { cuts, type Look, lookOf, seedOf, you } from "@/ui/people/look";
import { Initials, RoundPhoto } from "@/ui/Photo";
import { Text } from "@/ui/Text";
import { useColours } from "@/ui/theme";
import { photos } from "./examples";
import { Example } from "./Example";

const hats = [2, 7, 0, 6, 1, 0, 4, 6, 3, 0, 5, 7];
const hairs = [1, 3, 0, 2, 3, 0, 2, 3, 1, 1, 3, 0];

/** The twelve of the drawings: every hat once, every coat and every cut at least twice. */
const twelve = hats.map<Look>((hat, index) => ({
  papers: index % 8,
  top: index,
  coat: index % 5,
  cut: cuts[[2, 0, 1, 3, 0, 2, 3, 1, 0, 2, 1, 0][index] ?? 0] ?? "plain",
  hair: hairs[index] ?? 0,
  tilt: ([0, 1, -1] as const)[index % 3] ?? 0,
  hat,
}));

const keys = Array.from({ length: 48 }, (_, index) => index.toString(16).padStart(64, "0"));

export function PeoplePart() {
  const colours = useColours();
  return (
    <>
      <Example title="Twelve hats at 76, 44 and 32">
        {[76, 44, 32].map((size) => (
          <View key={size} style={styles.wrap} testID={`twelve-${size}`}>
            {twelve.map((look) => (
              <HiddenAvatar key={look.top} look={look} size={size} />
            ))}
          </View>
        ))}
      </Example>
      <Example title="From a key">
        <View style={styles.wrap} testID="from-keys">
          {keys.map((key) => (
            <HiddenAvatar key={key} look={lookOf(seedOf(key))} />
          ))}
        </View>
      </Example>
      <Example title="You, known people, groups">
        <View style={styles.wrap}>
          <HiddenAvatar look={you} size={64} />
          <RoundPhoto source={photos.tereza} size={64} />
          <Initials name="Jana Kováčová" />
          <Initials name="Šéf" />
          <Initials name="Tomáš Hruška" size={96} />
          <AvatarStack background={colours.page}>
            {twelve.slice(0, 3).map((look) => (
              <HiddenAvatar key={look.top} look={look} size={34} />
            ))}
          </AvatarStack>
          <AvatarStack background={colours.page} round>
            {["Eva Dvořáková", "Lucie Benešová"].map((name) => (
              <Initials key={name} name={name} size={34} />
            ))}
          </AvatarStack>
        </View>
        <Text variant="meta" colour="ink2">
          The orange hat is you. No key can produce it.
        </Text>
      </Example>
    </>
  );
}

const styles = StyleSheet.create({ wrap: { flexDirection: "row", flexWrap: "wrap", gap: 12 } });
