import { type Href, usePathname, useRouter } from "expo-router";
import { useEffect, useEffectEvent } from "react";

let left: string | null = null;

/** The navigator starts from nothing after another tab had the app, so this opens the page that was open before. */
export const useComeBack = () => {
  const pathname = usePathname();
  const router = useRouter();
  const comeBack = useEffectEvent(() => {
    if (left !== null && left !== pathname) router.push(left as Href);
  });
  const leave = useEffectEvent(() => {
    left = pathname;
  });
  useEffect(() => {
    comeBack();
    return () => leave();
  }, []);
};
