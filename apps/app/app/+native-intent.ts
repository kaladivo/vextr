import { removeSheets } from "@/ui/sheet/removal";

const invite = /(?:^vextr:|:\/\/[^/]+)\/*(?:friend|club)(?:[/#]|$)/;

/**
 * Runs for every opened link. An invite keeps its whole address, because the content decides what it is:
 * "vextr:friend/..." or "https://.../club#...".
 */
export function redirectSystemPath({ path }: { readonly path: string }) {
  removeSheets();
  return invite.test(path) ? `/invite?link=${encodeURIComponent(path)}` : path;
}
