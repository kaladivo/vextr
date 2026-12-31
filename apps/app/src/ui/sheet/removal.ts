import { usePathname } from "expo-router";
import { useEffect, useEffectEvent, useState } from "react";

const open = new Set<() => void>();

/** Before a link or a notification opens its page, because a sheet would stay over that page. */
export const removeSheets = () => {
  for (const remove of open) remove();
};

/** Whether the page that was open at first is still the one in front. */
export const useIsInFront = () => {
  const page = usePathname();
  const [first] = useState(page);
  return page === first;
};

/** A sheet never outlives the page it was opened on, whatever leads away from it. */
export const useRemoval = (remove: () => void) => {
  const isInFront = useIsInFront();
  const onRemove = useEffectEvent(remove);
  useEffect(() => {
    if (!isInFront) onRemove();
  }, [isInFront]);
  useEffect(() => {
    const entry = () => onRemove();
    open.add(entry);
    return () => void open.delete(entry);
  }, []);
};
