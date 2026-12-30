import { setBackgroundColorAsync } from "expo-system-ui";
import { useEffect } from "react";
import { useColours } from "@/ui/theme";

/** The window behind the app, which shows for a moment when the keyboard moves or the phone turns. */
export const usePageStyle = (_language: string) => {
  const { page } = useColours();
  useEffect(() => void setBackgroundColorAsync(page), [page]);
};

export const usePageTitle = (_title: string) => {};
