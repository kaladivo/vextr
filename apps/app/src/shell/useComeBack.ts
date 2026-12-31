import { type Href, usePathname, useRouter } from "expo-router";
import { useEffect, useEffectEvent } from "react";
import { useOpenedNotice } from "@/model";

let left: string | null = null;

/**
 * The navigator starts from nothing after another tab had the app, so this opens the page that was open before. But not
 * over the page of a notification that somebody tapped meanwhile.
 */
export const useComeBack = () => {
  const pathname = usePathname();
  const router = useRouter();
  const opened = useOpenedNotice();
  const comeBack = useEffectEvent(() => {
    if (left !== null && left !== pathname && !opened) router.push(left as Href);
  });
  const leave = useEffectEvent(() => {
    left = pathname;
  });
  useEffect(() => {
    comeBack();
    return () => leave();
  }, []);
};
