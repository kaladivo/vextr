import { useEffect, useState } from "react";
import { type Filters, model } from "@/model";

/** Short enough to feel like now, long enough to filter thousands of offers once for a word and not for every letter. */
const PAUSE = 120;

/** What is typed shows at once and reaches the filters after a short pause. */
export const useSearch = (filters: Filters) => {
  const [typed, setTyped] = useState(filters.search);
  const [applied, setApplied] = useState(filters.search);
  // Somebody else changed it, for example "Clear filters".
  if (filters.search !== applied) {
    setApplied(filters.search);
    setTyped(filters.search);
  }
  useEffect(() => {
    if (typed === filters.search) return;
    const timer = setTimeout(() => {
      setApplied(typed);
      model.market.setFilters({ ...filters, search: typed });
    }, PAUSE);
    return () => clearTimeout(timer);
  }, [filters, typed]);
  return [typed, setTyped] as const;
};
