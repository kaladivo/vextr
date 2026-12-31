/** A slow network gets this many milliseconds to give the page before the kept one opens. */
const PATIENCE = 2000;
const PAGE = "/";
/** Only these have a hash of their content in the name, so a file is right for every version that asks for it. */
const HASHED = /^\/(_expo\/static|assets)\//;

type Options = {
  /** It is also in the page. */
  readonly version: string;
  readonly files: readonly string[];
  readonly origin: string;
  readonly caches: CacheStorage;
  readonly fetch: (request: Request) => Promise<Response>;
  readonly patience?: number;
};

/** Keeps the page and the files of one version, all of them or nothing. Whatever else the app asks for goes past it. */
export function createVersions({ version, files, origin, caches, fetch, patience = PATIENCE }: Options) {
  /** Always asks the host, because a step back in the history would take an old page from the browser. */
  const fetchPage = (address: string | URL) => fetch(new Request(address, { cache: "no-cache", redirect: "manual" }));

  async function openPage({ url }: Request): Promise<Response> {
    const fetched = fetchPage(url);
    const late = new Promise<null>((resolve) => setTimeout(resolve, patience, null));
    const fresh = await Promise.race([fetched.catch(() => null), late]);
    if (fresh && (fresh.ok || fresh.type === "opaqueredirect")) return fresh;
    return (await caches.match(PAGE, { cacheName: version })) ?? fetched;
  }

  const openFile = async (request: Request): Promise<Response> =>
    (await caches.match(request, { ignoreVary: true })) ?? fetch(request);

  return {
    async keep(): Promise<void> {
      await caches.delete(version);
      const cache = await caches.open(version);
      try {
        await cache.addAll(files);
        const page = await fetchPage(new URL(PAGE, origin));
        const isOurs = page.ok && (await page.clone().text()).includes(version);
        if (!isOurs) throw new Error("Another version came in the meantime");
        await cache.put(PAGE, page);
      } catch (error) {
        await caches.delete(version);
        throw error;
      }
    },
    /** The version before stays for tabs that are still open with it. */
    async forgetOld(): Promise<void> {
      const others = (await caches.keys()).filter((name) => name !== version);
      await Promise.all(others.slice(0, -1).map((name) => caches.delete(name)));
    },
    /** Null when the request is not ours. */
    answer(request: Request): Promise<Response> | null {
      if (request.mode === "navigate") return openPage(request);
      const url = new URL(request.url);
      return url.origin === origin && HASHED.test(url.pathname) ? openFile(request) : null;
    },
  };
}
