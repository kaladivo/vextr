import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, useWindowDimensions, View, type ViewInstance } from "react-native";
import { Icon, type IconName } from "./Icon";
import { Joined } from "./Joined";
import { Row } from "./Row";
import { Sheet, useCloseSheet } from "./sheet";
import { Text } from "./Text";
import { useColours } from "./theme";
import { TARGET, Touch } from "./Touch";
import { useFocusBack } from "./useFocusBack";
import { usesMouse } from "./usesMouse";

export type MenuItem = {
  readonly icon?: IconName;
  readonly label: string;
  readonly onPress: () => void;
  readonly danger?: boolean;
  /** One of several answers, with a tick at the one that counts now. */
  readonly chosen?: boolean;
};

/** Where the button is that opened the menu. */
export type Anchor = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

const WIDTH = 240;
const PADDING = 6;
const EDGE = 8;

/** For the View around the button of a menu. */
export const useAnchor = () => {
  const ref = useRef<ViewInstance>(null);
  const measure = (open: (anchor: Anchor) => void) =>
    ref.current?.measureInWindow((x, y, width, height) => open({ x, y, width, height }));
  return { ref, measure };
};

/** A sheet on a phone. With a mouse it is a small menu at its button, where the pointer already is. */
export function Menu({
  title,
  quoted,
  items,
  anchor,
  open,
  onClose,
  children,
}: {
  readonly title: string;
  /** The title is what a person wrote. */
  readonly quoted?: boolean;
  readonly items: readonly MenuItem[];
  readonly anchor: Anchor | null;
  readonly open: boolean;
  readonly onClose: () => void;
  /** Above the items, for example a row of reactions. */
  readonly children?: ReactNode;
}) {
  if (usesMouse)
    return open && anchor ? (
      <Popover title={title} items={items} anchor={anchor} onClose={onClose}>
        {children}
      </Popover>
    ) : null;
  return (
    <Sheet open={open} onClose={onClose} title={title} {...(quoted && { quoted })}>
      {children}
      <SheetItems items={items} />
    </Sheet>
  );
}

function SheetItems({ items }: { readonly items: readonly MenuItem[] }) {
  const close = useCloseSheet();
  return (
    <Joined>
      {items.map(({ icon, label, danger, onPress }) => (
        <Row
          key={label}
          compact
          leading={icon && <Icon name={icon} size={20} colour={danger ? "bad" : "ink2"} />}
          aria-label={label}
          onPress={() => close(onPress)}
        >
          <Text strong colour={danger ? "bad" : "ink"}>
            {label}
          </Text>
        </Row>
      ))}
    </Joined>
  );
}

const itemsOf = (box: unknown) =>
  box instanceof HTMLElement ? [...box.querySelectorAll<HTMLElement>("[role=menuitem], [role=radio]")] : [];

/** Starts at the answer that counts now. Up and Down move between the items. Tab and Escape are handled by the Modal. */
const useArrowKeys = (list: RefObject<ViewInstance | null>) =>
  useEffect(() => {
    const items = itemsOf(list.current);
    (items.find((item) => item.ariaChecked === "true") ?? items[0])?.focus();
    const move = (event: KeyboardEvent) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step === undefined) return;
      const buttons = itemsOf(list.current);
      const now = buttons.findIndex((button) => button === document.activeElement);
      buttons[(now + step + buttons.length) % buttons.length]?.focus();
      event.preventDefault();
    };
    document.addEventListener("keydown", move);
    return () => document.removeEventListener("keydown", move);
  }, [list]);

export function Popover({
  title,
  items,
  anchor,
  onClose,
  children,
}: {
  readonly title: string;
  readonly items: readonly MenuItem[];
  readonly anchor: Anchor;
  readonly onClose: () => void;
  readonly children?: ReactNode;
}) {
  const colours = useColours();
  const window = useWindowDimensions();
  const [height, setHeight] = useState(0);
  const list = useRef<ViewInstance>(null);
  useArrowKeys(list);
  useFocusBack();
  const isChoice = items.some(({ chosen }) => chosen !== undefined);
  const below = anchor.y + anchor.height + 4;
  const top = below + height + EDGE > window.height ? Math.max(EDGE, anchor.y - height - 4) : below;
  const left = Math.min(Math.max(EDGE, anchor.x + anchor.width - WIDTH), window.width - WIDTH - EDGE);
  return (
    <Modal transparent animationType="none" onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} aria-hidden tabIndex={-1} />
      <View
        ref={list}
        role={isChoice ? "radiogroup" : "menu"}
        aria-label={title}
        onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
        style={[styles.menu, { top, left, backgroundColor: colours.raised, opacity: height === 0 ? 0 : 1 }]}
      >
        {children}
        {items.map((item) => (
          <PopoverItem key={item.label} {...item} onClose={onClose} />
        ))}
      </View>
    </Modal>
  );
}

function PopoverItem({ icon, label, danger, chosen, onPress, onClose }: MenuItem & { readonly onClose: () => void }) {
  return (
    <Touch
      role={chosen === undefined ? "menuitem" : "radio"}
      aria-checked={chosen}
      aria-label={label}
      onPress={() => {
        onClose();
        // First the focus goes back to the button, so that a sheet opened by this item returns there, too.
        setTimeout(onPress, 0);
      }}
      background="none"
      style={styles.item}
    >
      {icon && <Icon name={icon} size={20} colour={danger ? "bad" : "ink2"} />}
      <Text strong colour={danger ? "bad" : "ink"} style={styles.label}>
        {label}
      </Text>
      {chosen && <Icon name="check" size={18} />}
    </Touch>
  );
}

const styles = StyleSheet.create({
  menu: { position: "absolute", width: WIDTH, borderRadius: 18, padding: PADDING },
  item: {
    minHeight: TARGET,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  label: { flexGrow: 1, flexShrink: 1 },
});
