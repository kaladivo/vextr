import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { Text } from "./Text";
import { useColours } from "./theme";

/** The same two leaves as in the pictures, open. */
export function LogoMark({ size }: { readonly size: number }) {
  const { ink, act } = useColours();
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <Circle cx={24} cy={11.5} r={7.5} fill={act} />
      <Path d="M23 45L4.5 9.5A1.6 1.6 0 0 1 6 7.2C15 7.5 21.5 14 23 25Z" fill={ink} />
      <Path d="M25 45L43.5 9.5A1.6 1.6 0 0 0 42 7.2C33 7.5 26.5 14 25 25Z" fill={ink} />
    </Svg>
  );
}

export function Logo({ size = 20 }: { readonly size?: number }) {
  const font = size * 0.86;
  return (
    <View style={[styles.logo, { gap: font * 0.3 }]} role="img" aria-label="Vextr">
      <LogoMark size={size * 1.34} />
      <Text variant="price" cap={1} style={{ fontSize: font, lineHeight: font * 1.25, letterSpacing: font * -0.035 }}>
        Vextr
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ logo: { flexDirection: "row", alignItems: "center" } });
