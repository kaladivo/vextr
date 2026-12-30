import { type Href, usePathname, useRouter } from "expo-router";
import { useRoom } from "@/ui/theme";

/** For the rows of the account. Next to the list one page takes the place of the other, or Back would walk through them. */
export const useOpenPage = () => {
  const router = useRouter();
  const pathname = usePathname();
  const { isWide } = useRoom();
  return {
    /** Undefined where the page does not stand next to the list. */
    isOpen: (path: string) => (isWide ? pathname === path || pathname.startsWith(`${path}/`) : undefined),
    open: (href: Href) => {
      if (isWide && pathname.startsWith("/account/")) router.replace(href);
      else router.push(href);
    },
  };
};
