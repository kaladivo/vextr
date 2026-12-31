import { Platform } from "react-native";

/** For words that no keyboard may learn or suggest. Most keyboards of Android obey only the type for passwords. */
export const secretInput = {
  autoCapitalize: "none",
  autoComplete: "off",
  autoCorrect: false,
  spellCheck: false,
  importantForAutofill: "no",
  ...(Platform.OS === "android" && ({ keyboardType: "visible-password" } as const)),
} as const;
