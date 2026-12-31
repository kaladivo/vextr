import type { FlashListRef } from "@shopify/flash-list";
import { useEffect, useRef } from "react";

/** For a list. It goes back to its top when `subject`, for example what is searched for, changes. */
export const useListTop = <Item>(subject: unknown) => {
  const list = useRef<FlashListRef<Item>>(null);
  const shown = useRef(subject);
  useEffect(() => {
    if (shown.current === subject) return;
    shown.current = subject;
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [subject]);
  return list;
};

/** A list that starts again at its top must not hold on to the row that was in view. */
export const STARTS_AGAIN = { disabled: true } as const;
