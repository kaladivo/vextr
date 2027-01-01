import { useSyncExternalStore } from "react";
import { useI18n } from "@/i18n";
import { type Id, model, useHiddenCircles, useHiddenOffers } from "@/model";
import { Snack } from "@/ui/Messages";

/** What was hidden last. It outlives the page that hid it, so that the market can offer to take it back. */
type Hidden = { readonly what: "offer" | "circle"; readonly ids: readonly Id[] };

let hidden: Hidden | null = null;
const listeners = new Set<() => void>();

const show = (next: Hidden | null) => {
  hidden = next;
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const forget = () => show(null);

export const hideOffer = (id: Id) => {
  model.market.hide(id, true);
  show({ what: "offer", ids: [id] });
};

export const hideCircle = (ids: readonly Id[]) => {
  for (const id of ids) model.market.hideCircle(id, true);
  show({ what: "circle", ids });
};

const takeBack = ({ what, ids }: Hidden) => {
  for (const id of ids) {
    if (what === "offer") model.market.hide(id, false);
    else model.market.hideCircle(id, false);
  }
  forget();
};

/** Hidden circles and offers, to know whether there is something on their page. */
export const useHiddenCount = () => useHiddenCircles().length + useHiddenOffers().length;

export const useHidden = () => useSyncExternalStore(subscribe, () => hidden);

export function HiddenSnack() {
  const { t } = useI18n();
  const last = useHidden();
  if (!last) return null;
  return (
    <Snack
      key={last.ids.join()}
      text={last.what === "offer" ? t("market.card.hiddenToast") : t("market.circleHiddenToast")}
      action={{ label: t("market.card.undo"), onPress: () => takeBack(last) }}
      onEnd={forget}
    />
  );
}
