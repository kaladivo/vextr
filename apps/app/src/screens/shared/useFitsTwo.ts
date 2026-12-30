import { usePane, useTextScale } from "@/ui/theme";

/** Room for two fields with words in them next to each other. Large text on a small phone has none. */
export const useFitsTwo = () => usePane().width / useTextScale() >= 300;
