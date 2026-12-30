import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { useColours } from "./theme";
import { usesMouse } from "./usesMouse";

type Tip = { readonly label: string; readonly key: string | undefined; readonly place: DOMRect };

const DELAY = 500;
const DISTANCE = 8;
const EDGE = 8;

const tipOf = (target: EventTarget | null): Tip | null => {
  const control = target instanceof Element ? target.closest<HTMLElement>("[data-tip]") : null;
  if (!control) return null;
  const { tip = "", tipkey } = control.dataset;
  return { label: tip, key: tipkey, place: control.getBoundingClientRect() };
};

const useTip = () => {
  const [tip, setTip] = useState<Tip | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    let timer: number | undefined;
    const show = (next: Tip | null, delay: number) => {
      clearTimeout(timer);
      if (next && delay > 0) timer = window.setTimeout(() => setTip(next), delay);
      else setTip(next);
    };
    const hide = () => show(null, 0);
    if (usesMouse) {
      document.addEventListener("pointerover", ({ target }) => show(tipOf(target), DELAY), options);
      document.addEventListener("pointerdown", hide, options);
    }
    document.addEventListener(
      "focusin",
      ({ target }) => target instanceof Element && target.matches(":focus-visible") && show(tipOf(target), 0),
      options,
    );
    for (const name of ["focusout", "scroll"]) document.addEventListener(name, hide, options);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);

  const isShown = tip !== null;
  useEffect(() => {
    if (!isShown) return;
    // Escape closes one thing at a time, and a dialog closes when the key goes up.
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    let isMine = false;
    const down = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      isMine = true;
    };
    const up = (event: KeyboardEvent) => {
      if (!isMine) return;
      event.stopImmediatePropagation();
      setTip(null);
    };
    window.addEventListener("keydown", down, options);
    window.addEventListener("keyup", up, options);
    return () => controller.abort();
  }, [isShown]);

  return tip;
};

/** Names every icon without a word, for a mouse and for a keyboard. A control asks for it with the `tip` of Touch. */
export function Tooltips() {
  const tip = useTip();
  const colours = useColours();
  const [size, setSize] = useState({ width: 0, height: 0 });
  if (!tip) return null;
  const { label, key, place } = tip;
  const below = place.bottom + DISTANCE;
  const top = below + size.height + EDGE > window.innerHeight ? place.top - DISTANCE - size.height : below;
  const middle = place.left + (place.width - size.width) / 2;
  const left = Math.max(EDGE, Math.min(middle, window.innerWidth - size.width - EDGE));
  return createPortal(
    // Screen readers have the name of the control already.
    <View
      aria-hidden
      onLayout={({ nativeEvent }) => setSize(nativeEvent.layout)}
      style={[styles.tip, { top, left, backgroundColor: colours.ink, opacity: size.width === 0 ? 0 : 1 }]}
    >
      <Text variant="meta" strong colour="page">
        {label}
      </Text>
      {key !== undefined && (
        <Text variant="meta" strong colour="page" style={styles.key}>
          {key}
        </Text>
      )}
    </View>,
    document.body,
  );
}

const styles = StyleSheet.create({
  tip: {
    position: "fixed",
    zIndex: 10_000,
    flexDirection: "row",
    gap: 8,
    borderRadius: 9,
    paddingVertical: 5,
    paddingHorizontal: 10,
    pointerEvents: "none",
  },
  key: { opacity: 0.7 },
});
