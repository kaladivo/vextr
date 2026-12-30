/** Call often inside heavy loops: hands control back to the event loop once `sliceMs` was used up. */
export type Pace = () => Promise<void>;

export function createPacer(sliceMs: number): Pace {
  let sliceStart = performance.now();
  return async () => {
    if (performance.now() - sliceStart < sliceMs) return;
    await new Promise((resolve) => setTimeout(resolve, 0));
    sliceStart = performance.now();
  };
}
