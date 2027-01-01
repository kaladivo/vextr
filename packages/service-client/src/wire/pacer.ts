/** Call often inside heavy loops: hands control back to the event loop once `sliceMs` was used up. */
export type Pace = () => Promise<void>;

/** Shared, because a pause of one pacer gives the event loop a turn for all of them. */
let sliceStart: number;

export function createPacer(sliceMs = 8): Pace {
  sliceStart = performance.now();
  return async () => {
    if (performance.now() - sliceStart < sliceMs) return;
    await new Promise((resolve) => setTimeout(resolve, 0));
    sliceStart = performance.now();
  };
}
