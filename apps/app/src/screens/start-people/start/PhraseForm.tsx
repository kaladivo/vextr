import type { ClipboardEvent, ReactNode } from "react";
import { View } from "react-native";
import { entryName } from "../parts/entryName";

/** One line drops the ends of lines without a space, and two words become one. The command also keeps "Undo". */
const pasteOnOneLine = (event: ClipboardEvent) => {
  event.preventDefault();
  document.execCommand("insertText", false, event.clipboardData.getData("text").replace(/\s+/g, " "));
};

/** Password managers fill in and save words together with a user name. */
export function PhraseForm({ words, children }: { readonly words: readonly string[]; readonly children: ReactNode }) {
  const name = words.length > 0 ? entryName(words) : "";
  return (
    <form method="post" onSubmit={(event) => event.preventDefault()} onPaste={pasteOnOneLine}>
      {/* A new input for every name, because Chromium remembers the one it filled in and would save other words under it. */}
      <input key={name} name="username" autoComplete="username" defaultValue={name} hidden />
      <View>{children}</View>
    </form>
  );
}
