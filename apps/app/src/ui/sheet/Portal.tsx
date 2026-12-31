import { type ReactNode, useEffect, useRef } from "react";
import { Modal, StyleSheet, View, type ViewInstance } from "react-native";
import { useAndroidBack } from "../useAndroidBack";
import { useFocusBack } from "../useFocusBack";

type Props = { readonly children: ReactNode; readonly onRequestClose: () => void };

/** Starts at the heading, so that a screen reader says what opened. A field that asks for the focus keeps it. */
function StartAtHeading({ children }: { readonly children: ReactNode }) {
  const ref = useRef<ViewInstance>(null);
  // In here and not around the Modal, which would have the last word when it closes over another sheet.
  useFocusBack();
  useEffect(() => {
    const box: unknown = ref.current;
    if (!(box instanceof HTMLElement) || box.contains(document.activeElement)) return;
    const heading = box.querySelector<HTMLElement>("h1, h2, h3, [role=heading]");
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus();
  }, []);
  return (
    <View ref={ref} style={styles.fill}>
      {children}
    </View>
  );
}

/** Above everything, with the focus kept inside and Escape as the way out. */
export function Portal({ children, onRequestClose }: Props) {
  useAndroidBack(onRequestClose);
  return (
    <Modal transparent animationType="none" onRequestClose={onRequestClose}>
      <StartAtHeading>{children}</StartAtHeading>
    </Modal>
  );
}

/** A route on web is a dialog, too, so it needs the same treatment. */
export const RoutePortal = Portal;

export function PortalHost({ children }: { readonly children: ReactNode }) {
  return children;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
