import { StyleSheet, View } from "react-native";
import { Icon, type IconName } from "@/ui/Icon";
import { icons } from "@/ui/icons";
import { Logo } from "@/ui/Logo";
import { Text } from "@/ui/Text";
import { type Colour, useColours } from "@/ui/theme";
import { type TypeRole, type } from "@/ui/theme/type";
import { Example } from "./Example";

const samples: Partial<Record<TypeRole, string>> = {
  display: "Žižkov, Košice, Ďáblice",
  empty: "Bring people to see offers",
  heading: "Kto ju uvidí",
  price: "10\u00a0000\u00a0– 250\u00a0000\u00a0Kč",
  large: "Příliš žluťoučký kůň",
};

export function FoundationPart() {
  const colours = useColours();
  return (
    <>
      <Example title="Logo">
        <Logo size={44} />
        <Logo />
      </Example>
      <Example title="Type">
        {(Object.keys(type) as TypeRole[]).map((role) => (
          <View key={role}>
            <Text variant="time" colour="ink2">
              {`${role} ${type[role].size}/${type[role].line}`}
            </Text>
            <Text variant={role}>{samples[role] ?? "Oba máte v\u00a0kontaktech: Eva"}</Text>
          </View>
        ))}
      </Example>
      <Example title="Icons">
        <View style={styles.wrap}>
          {(Object.keys(icons) as IconName[]).map((name) => (
            <View key={name} style={styles.icon}>
              <Icon name={name} size={32} />
              <Text variant="time" colour="ink2">
                {name}
              </Text>
            </View>
          ))}
        </View>
      </Example>
      <Example title="Colours">
        <View style={styles.wrap}>
          {(Object.keys(colours) as Colour[]).map((name) => (
            <View key={name} style={styles.icon}>
              <View style={[styles.colour, { backgroundColor: colours[name], borderColor: colours.ink2 }]} />
              <Text variant="time" colour="ink2">
                {name}
              </Text>
            </View>
          ))}
        </View>
      </Example>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  icon: { width: 60, alignItems: "center", gap: 4 },
  colour: { width: 40, height: 40, borderRadius: 12, borderWidth: 1 },
});
