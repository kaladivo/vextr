import { type ComponentType, useRef } from "react";
import { flushSync } from "react-dom";
import { useI18n } from "@/i18n";
import { Button } from "@/ui/Button";
import { entryName } from "../parts/entryName";

type Props = {
  readonly words: readonly string[];
  /** Nobody tells the page whether the words were saved. It has to take this button away. */
  readonly onAsked: () => void;
};

/**
 * Browsers and extensions offer to save a form that is sent and then goes away. The words are in it only for that
 * moment. `requestSubmit` runs `onSubmit`, which keeps the browser from sending anything.
 */
function SaveButton({ words, onAsked }: Props) {
  const { t } = useI18n();
  const form = useRef<HTMLFormElement>(null);
  const username = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);

  const ask = () => {
    for (const [input, value] of [[username.current, entryName(words)], [password.current, words.join(" ")]] as const) {
      if (!input) return;
      input.value = value;
      // Extensions keep only what was typed.
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    form.current?.requestSubmit();
    flushSync(onAsked);
    // Chromium waits for a new page. This is the same one, and its address stays without the words.
    window.history.replaceState(window.history.state, "");
  };

  return (
    <>
      <form ref={form} method="post" aria-hidden style={hidden} onSubmit={(event) => event.preventDefault()}>
        <input ref={username} name="username" autoComplete="username" tabIndex={-1} />
        <input ref={password} name="password" type="password" autoComplete="new-password" tabIndex={-1} />
      </form>
      <Button label={t("account.recovery.saveToManager")} onPress={ask} />
    </>
  );
}

const hidden = { position: "absolute", opacity: 0, pointerEvents: "none" } as const;

export const SaveToManager: ComponentType<Props> | null = SaveButton;
