export type Timer = { set(ms: number): void; clear(): void };

/** One pending call at most. Setting it again replaces the earlier one. */
export function createTimer(run: () => void): Timer {
  let handle: ReturnType<typeof setTimeout> | undefined;
  const clear = () => {
    clearTimeout(handle);
    handle = undefined;
  };
  return {
    clear,
    set(ms) {
      clear();
      handle = setTimeout(run, ms);
    },
  };
}
