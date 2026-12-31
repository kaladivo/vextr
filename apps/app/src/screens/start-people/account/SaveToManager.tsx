import { type ComponentType, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { Button } from "@/ui/Button";
import { InfoRow } from "@/ui/Notes";
import { entryName } from "../parts/entryName";

type Props = { readonly words: readonly string[] };

/**
 * Browsers and extensions offer to save a form that is sent and then goes away. The words are in it only for that
 * moment, and nothing is sent. Nobody tells the page whether they were saved.
 */
function SaveButton({ words }: Props) {
  const { t } = useI18n();
  const [isAsked, setIsAsked] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const username = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);

  const ask = () => {
    // The form is back for whoever asks again.
    flushSync(() => setIsAsked(false));
    for (const [input, value] of [[username.current, entryName(words)], [password.current, words.join(" ")]] as const) {
      if (!input) return;
      input.value = value;
      // Extensions keep only what was typed.
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    form.current?.requestSubmit();
    flushSync(() => setIsAsked(true));
    // Chromium waits for a new page. This is the same one, and its address stays without the words.
    window.history.replaceState(window.history.state, "");
  };

  return (
    <View>
      {!isAsked && (
        <form ref={form} method="post" aria-hidden style={hidden} onSubmit={(event) => event.preventDefault()}>
          <input ref={username} name="username" autoComplete="username" tabIndex={-1} />
          <input ref={password} name="password" type="password" autoComplete="new-password" tabIndex={-1} />
        </form>
      )}
      <View role="status" style={isAsked && styles.note}>
        {isAsked && <InfoRow icon="key">{t("account.recovery.managerPrompted")}</InfoRow>}
      </View>
      <Button label={t("account.recovery.saveToManager")} onPress={ask} />
    </View>
  );
}

const hidden = { position: "absolute", opacity: 0, pointerEvents: "none" } as const;
const styles = StyleSheet.create({ note: { paddingBottom: 8 } });

export const SaveToManager: ComponentType<Props> | null = SaveButton;
