import { statSync } from "node:fs";
import { join } from "node:path";
import vercel from "../../vercel.json";

type Route = {
  readonly src?: string;
  readonly dest?: string;
  readonly status?: number;
  readonly headers?: Readonly<Record<string, string | undefined>>;
  readonly handle?: string;
};
const routes: readonly Route[] = vercel.routes;

function answer(site: string, path: string): Response {
  const headers = new Headers();
  const fileAt = (place: string) => new Response(Bun.file(join(site, place)), { headers });
  for (const { src, dest, status, headers: added = {}, handle } of routes) {
    if (handle === "filesystem" && statSync(join(site, path), { throwIfNoEntry: false })?.isFile()) return fileAt(path);
    if (!src || !new RegExp(`^${src}$`).test(path)) continue;
    // The servers of a test are on this machine, and none of them has a certificate.
    for (const [name, value = ""] of Object.entries(added)) headers.set(name, value.replace("https: wss:", "https: wss: http: ws:"));
    if (status) return new Response(null, { status, headers });
    if (dest) return fileAt(dest);
  }
  return new Response(null, { status: 404, headers });
}

/** Serves an export the way `vercel.json` says. */
export function startHost(site: string, name: string, port: number) {
  let current = site;
  const asked: string[] = [];
  const start = () =>
    Bun.serve({
      port,
      fetch({ url }) {
        const path = decodeURIComponent(new URL(url).pathname);
        asked.push(path);
        return answer(current, path);
      },
    });
  let server: ReturnType<typeof start> | null = start();
  const stop = async () => {
    await server?.stop(true);
    server = null;
  };
  return {
    origin: `http://${name}.localhost:${port}`,
    /** What was asked since the last time. */
    takeAsked: () => asked.splice(0),
    deploy(next: string) {
      current = next;
    },
    /** Nothing answers until `goUp`. */
    goDown: stop,
    goUp() {
      server ??= start();
    },
    stop,
  };
}
