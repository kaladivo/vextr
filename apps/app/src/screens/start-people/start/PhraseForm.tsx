import type { ReactNode } from "react";
import { View } from "react-native";
import { entryName } from "../parts/entryName";

/** Password managers fill in and save words together with a user name. */
export function PhraseForm({ words, children }: { readonly words: readonly string[]; readonly children: ReactNode }) {
  const name = words.length > 0 ? entryName(words) : "";
  return (
    <form method="post" onSubmit={(event) => event.preventDefault()}>
      {/* A new input for every name, because Chromium remembers the one it filled in and would save other words under it. */}
      <input key={name} name="username" autoComplete="username" defaultValue={name} hidden />
      <View>{children}</View>
    </form>
  );
}
