import { Fragment, type ReactNode, useEffect, useId, useSyncExternalStore } from "react";
import { BackHandler, StyleSheet, View } from "react-native";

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

const useBack = (onRequestClose: () => void) =>
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      onRequestClose();
      return true;
    });
    return () => subscription.remove();
  }, [onRequestClose]);

/**
 * Draws the children in the PortalHost at the root of the app. A Modal would be simpler, but it is a window of its own,
 * where the keyboard does not report its height.
 */
export function Portal({ children, onRequestClose }: Props) {
  const id = useId();
  useBack(onRequestClose);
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
  useBack(onRequestClose);
  return <View style={styles.fill}>{children}</View>;
}

export function PortalHost() {
  const shown = useSyncExternalStore(subscribe, () => entries);
  return shown.map(({ id, node }) => (
    <Fragment key={id}>
      <View style={StyleSheet.absoluteFill}>{node}</View>
    </Fragment>
  ));
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
