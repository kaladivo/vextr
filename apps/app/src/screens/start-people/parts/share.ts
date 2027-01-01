import { type SetStringAndroidOptions, setStringAsync } from "expo-clipboard";
import { useEffect, useState } from "react";
import { Platform, Share } from "react-native";

const COPIED_TIME = 2000;

/** Whether the system has a menu for sharing. Many browsers on computers do not, so the text is copied there. */
export const canShare = Platform.OS !== "web" || "share" in navigator;

/** For a button that says "Copied" for a moment. */
export const useShare = () => {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_TIME);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async (text: string, android?: SetStringAndroidOptions) => setCopied(await setStringAsync(text, { android }));
  return {
    copied,
    copy,
    share: async (message: string) => {
      if (!canShare) return copy(message);
      // Closing the menu of the system without a choice rejects on web.
      await Share.share({ message }).catch(() => undefined);
    },
  };
};
