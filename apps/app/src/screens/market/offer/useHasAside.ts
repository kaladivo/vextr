import { usePane, useRoom } from "@/ui/theme";

/** The connections and the main action stand beside the offer. The request is written there too, not in a sheet. */
export const useHasAside = () => {
  const { width } = usePane();
  const { hasRail, isLow } = useRoom();
  return hasRail && !isLow && width >= 620;
};
