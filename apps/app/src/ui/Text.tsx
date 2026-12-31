import type { ReactNode, Ref } from "react";
import {
  Platform,
  StyleSheet,
  Text as NativeText,
  type TextInstance,
  type TextProps as NativeTextProps,
  type TextStyle,
} from "react-native";
import { type Colour, useColours, useTextScale } from "./theme";
import { scalesItself } from "./theme/textScale";
import { fonts, type TypeRole, type } from "./theme/type";

/** In the title font the caron of a ď covers the space after it. */
const clearCarons = (text: string) => text.replaceAll("ď ", "ď\u00a0 ");

const titleRoles: ReadonlySet<TypeRole> = new Set(["poster", "display", "empty", "heading", "page"]);

const SMALL = 14;

/** The size of a type role at the current text scale. On native it is unscaled, because the view scales it. */
export const useTypeStyle = (variant: TypeRole, strong = false, cap: number = type[variant].cap): TextStyle => {
  const role: (typeof type)[TypeRole] = type[variant];
  const textScale = useTextScale();
  const scale = scalesItself ? 1 : Math.min(textScale, cap);
  // Android has the cap only for the letters. Large letters never reach it, because Android scales them less.
  const lineScale = Platform.OS === "android" && role.size < SMALL ? Math.min(1, cap / textScale) : scale;
  return {
    fontFamily: fonts[strong ? "strong" : role.font],
    fontSize: role.size * scale,
    lineHeight: role.line * lineScale,
    ...("tracking" in role && {
      letterSpacing: role.tracking * role.size * scale,
    }),
  };
};

export type TextProps = Pick<
  NativeTextProps,
  | "accessibilityLabel"
  | "accessibilityLiveRegion"
  | "nativeID"
  | "numberOfLines"
  | "onLayout"
  | "role"
  | "selectable"
  | "style"
  | "testID"
> & {
  readonly ref?: Ref<TextInstance>;
  readonly children: ReactNode;
  readonly variant?: TypeRole;
  readonly strong?: boolean;
  readonly colour?: Colour;
  readonly centred?: boolean;
  /** Makes it a heading. Titles are headings already: of the page, or of the part that is empty. */
  readonly level?: 1 | 2;
  /** The largest text scale this text follows. The role has a good default. */
  readonly cap?: number;
};

export function Text({
  variant = "body",
  strong = false,
  colour = "ink",
  centred = false,
  cap = type[variant].cap,
  level,
  style,
  children,
  ...rest
}: TextProps) {
  const colours = useColours();
  const typeStyle = useTypeStyle(variant, strong, cap);
  const isTitle = titleRoles.has(variant);
  const heading = level ?? (isTitle ? (variant === "empty" ? 2 : 1) : undefined);
  return (
    <NativeText
      {...rest}
      maxFontSizeMultiplier={cap}
      {...(heading && { role: "heading", "aria-level": heading })}
      {...(Platform.OS === "android" && {
        textBreakStrategy: isTitle ? "balanced" : "simple",
      })}
      style={[typeStyle, { color: colours[colour] }, centred && styles.centred, isTitle && balanced, style]}
    >
      {isTitle && typeof children === "string" ? clearCarons(children) : children}
    </NativeText>
  );
}

// textWrap is a style that only browsers know.
const balanced = Platform.select({ web: { textWrap: "balance" } as object });

const styles = StyleSheet.create({ centred: { textAlign: "center" } });
