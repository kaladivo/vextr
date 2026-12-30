const invite = /(?:^vextr:|:\/\/[^/]+)\/*(?:friend|club)[/#]./;

/** An invite keeps its whole address, because the content decides what it is: "vextr:friend/..." or "https://.../club#...". */
export function redirectSystemPath({ path }: { readonly path: string }) {
  return invite.test(path) ? `/invite?link=${encodeURIComponent(path)}` : path;
}
