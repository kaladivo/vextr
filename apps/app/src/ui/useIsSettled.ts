import { useEffect, useRef } from "react";

const SETTLES_AFTER = 500;

/** False just after the state changed, when a second tap would land on a button that was not there before. */
export const useIsSettled = (state: string, settlesAfter = SETTLES_AFTER) => {
  const last = useRef({ state, since: 0 });
  useEffect(() => {
    if (last.current.state !== state) last.current = { state, since: Date.now() };
  }, [state]);
  return () => Date.now() - last.current.since > settlesAfter;
};
