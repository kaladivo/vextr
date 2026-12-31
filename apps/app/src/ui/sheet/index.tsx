import { type Href, useNavigation, useRoute, useRouter } from "expo-router";
import { useState } from "react";
import { Portal, RoutePortal } from "./Portal";
import { type SheetContent, SheetPanel } from "./SheetPanel";

export { PortalHost } from "./Portal";
export { removeSheets } from "./removal";
export { type SheetContent, useCloseSheet, useSheetArtHeight } from "./SheetPanel";

/**
 * A sheet that belongs to the screen that shows it, for a question or a short choice. On Android its content is drawn at
 * the root of the app, so it sees only the contexts from there: theme, texts and the model.
 */
export function Sheet({
  open,
  onClose,
  ...content
}: SheetContent & { readonly open: boolean; readonly onClose: () => void }) {
  // Stays until it slid away.
  const [isHere, setIsHere] = useState(open);
  if (open && !isHere) setIsHere(true);
  if (!open && !isHere) return null;
  return (
    <SheetPanel
      content={content}
      portal={Portal}
      isOpen={open}
      onClosed={() => {
        setIsHere(false);
        if (open) onClose();
      }}
    />
  );
}

/** The whole content of a route that is a sheet over the screen before it. Back, a link and a reload work. */
export function SheetScreen({
  fallback,
  ...content
}: SheetContent & {
  /** The screen below, for when the route was opened by a link. */
  readonly fallback: Href;
}) {
  const router = useRouter();
  const navigation = useNavigation();
  const { key } = useRoute();
  // Its own route and not the last one, which can be a page that a link opened over it.
  const remove = () => {
    const stack = navigation.getState();
    if (stack && stack.routes[0]?.key !== key)
      navigation.dispatch({ type: "POP", payload: { count: 1 }, source: key, target: stack.key });
    else if (navigation.isFocused()) router.replace(fallback);
  };
  return <SheetPanel content={content} portal={RoutePortal} isOpen onClosed={remove} />;
}
