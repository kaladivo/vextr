import { useState } from "react";

const SHOWN = 3;

/** The first ones of a list that would push everything below it out of sight, until somebody asks for the rest. */
export const useFolded = <Item>(items: readonly Item[], folds = true) => {
  const [showsAll, setShowsAll] = useState(false);
  // One row less is not worth a button.
  const isFolded = folds && !showsAll && items.length > SHOWN + 1;
  return { shown: isFolded ? items.slice(0, SHOWN) : items, isFolded, showAll: () => setShowsAll(true) };
};
