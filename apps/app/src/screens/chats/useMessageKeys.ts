import { type RefObject, useEffect } from "react";
import { Platform, type ViewInstance } from "react-native";

const MESSAGES = "[data-message]";
/** The bubble comes first, then Reply and More. */
const CONTROLS = "[role=group], [role=button]";

const controlsOf = (message: HTMLElement) => [...message.querySelectorAll<HTMLElement>(CONTROLS)];

const lastInView = (messages: readonly HTMLElement[], box: HTMLElement) => {
  const { bottom } = box.getBoundingClientRect();
  return messages.findLast((message) => message.getBoundingClientRect().top < bottom);
};

/**
 * In a browser the messages are one stop of the Tab key, and the arrows move between them. Reply and More come after
 * the message with the focus and are no stops in the others.
 */
export const useMessageKeys = (ref: RefObject<ViewInstance | null>) =>
  useEffect(() => {
    const box: unknown = ref.current;
    if (Platform.OS !== "web" || !(box instanceof HTMLElement)) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const messages = [...box.querySelectorAll<HTMLElement>(MESSAGES)];
      const current = messages.find((message) => message.contains(document.activeElement));
      if (event.key === "Tab") {
        const stop = current ?? lastInView(messages, box);
        for (const message of messages)
          for (const control of controlsOf(message)) control.tabIndex = message === stop ? 0 : -1;
        return;
      }
      const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
      if (!current || step === undefined) return;
      event.preventDefault();
      const next = messages[messages.indexOf(current) + step];
      const [bubble] = next ? controlsOf(next) : [];
      if (!bubble) return;
      bubble.tabIndex = 0;
      bubble.focus();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [ref]);
