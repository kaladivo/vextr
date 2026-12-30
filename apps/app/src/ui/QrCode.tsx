import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { toQR } from "toqr";

const QUIET = 4;

const pathOf = (modules: Uint8Array, size: number) => {
  let path = "";
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!modules[y * size + x]) continue;
      const start = x;
      while (x < size && modules[y * size + x]) x++;
      path += `M${start} ${y}h${x - start}v1h${start - x}z`;
    }
  }
  return path;
};

/** Dark on white in both modes, because many scanners cannot read it the other way round. */
export function QrCode({
  value,
  label,
  size = 264,
  expired = false,
}: {
  readonly value: string;
  /** For example "Show QR code". */
  readonly label: string;
  readonly size?: number;
  readonly expired?: boolean;
}) {
  const modules = toQR(value);
  const count = Math.sqrt(modules.length);
  const field = count + QUIET * 2;
  return (
    <View
      role="img"
      aria-label={label}
      style={[styles.square, { width: size, height: size }, expired && styles.expired]}
    >
      <Svg width={size} height={size} viewBox={`${-QUIET} ${-QUIET} ${field} ${field}`}>
        <Path d={pathOf(modules, count)} fill="#141414" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  square: { borderRadius: 20, overflow: "hidden", backgroundColor: "#FFFFFF" },
  expired: { opacity: 0.4 },
});
