import { useEffect, useState } from "react";

/**
 * On web, goes back to what opened a sheet or a menu. The Modal does the same, but forgets it when a field or an item in
 * it takes the focus.
 */
export const useFocusBack = () => {
  const [opener] = useState(() => (typeof document === "undefined" ? null : document.activeElement));
  useEffect(
    () => () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    },
    [opener],
  );
};
