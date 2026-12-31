import { headers } from "../vercel.json";

const dist = `${import.meta.dir}/../dist`;

const headersFor = (path: string) =>
  Object.fromEntries(
    headers
      .filter(({ source }) => new RegExp(`^${source}$`).test(path))
      .flatMap((rule) => rule.headers.map(({ key, value }) => [key, value])),
  );

/** Serves the built pages with the headers that Vercel will send. */
const server = Bun.serve({
  port: Number(process.env.PORT ?? 4173),
  async fetch(request) {
    const { pathname } = new URL(request.url);
    const file = Bun.file(dist + (pathname.endsWith("/") ? `${pathname}index.html` : pathname));
    const found = await file.exists();
    return new Response(found ? file : Bun.file(`${dist}/404.html`), {
      status: found ? 200 : 404,
      headers: headersFor(pathname),
    });
  },
});

console.log(`${server.url}`);
