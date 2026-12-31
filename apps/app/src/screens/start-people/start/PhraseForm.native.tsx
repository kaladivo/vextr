import type { ReactNode } from "react";
import { View } from "react-native";

export const PhraseForm = ({ children }: { readonly words: readonly string[]; readonly children: ReactNode }) => (
  <View>{children}</View>
);
