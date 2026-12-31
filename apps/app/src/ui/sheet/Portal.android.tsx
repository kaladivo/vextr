import { type ReactNode, useEffect, useId, useSyncExternalStore } from "react";
import { StyleSheet, View } from "react-native";
import { useAndroidBack } from "../useAndroidBack";

type Props = { readonly children: ReactNode; readonly onRequestClose: () => void };

type Entry = { readonly id: string; readonly node: ReactNode };

let entries: readonly Entry[] = [];
const listeners = new Set<() => void>();

const publish = (next: readonly Entry[]) => {
  entries = next;
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/**
 * Draws the children in the PortalHost at the root of the app. A Modal would be simpler, but it is a window of its own,
 * where the keyboard does not report its height.
 */
export function Portal({ children, onRequestClose }: Props) {
  const id = useId();
  useAndroidBack(onRequestClose);
  useEffect(() => {
    const others = entries.filter((entry) => entry.id !== id);
    const isNew = others.length === entries.length;
    publish(
      isNew
        ? [...entries, { id, node: children }]
        : entries.map((entry) => (entry.id === id ? { id, node: children } : entry)),
    );
  }, [children, id]);
  useEffect(() => () => publish(entries.filter((entry) => entry.id !== id)), [id]);
  return null;
}

/** The route is presented over the screen below it already. */
export function RoutePortal({ children, onRequestClose }: Props) {
  useAndroidBack(onRequestClose);
  return <View style={styles.fill}>{children}</View>;
}

/**
 * Around the whole app. TalkBack finds only what is on top. Android would collapse these views while they are not hidden
 * and attach their content anew, which takes the focus away from a field.
 */
export function PortalHost({ children }: { readonly children: ReactNode }) {
  const shown = useSyncExternalStore(subscribe, () => entries);
  return (
    <>
      <View collapsable={false} style={styles.fill} aria-hidden={shown.length > 0}>
        {children}
      </View>
      {shown.map(({ id, node }, index) => (
        <View key={id} collapsable={false} style={StyleSheet.absoluteFill} aria-hidden={index < shown.length - 1}>
          {node}
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
