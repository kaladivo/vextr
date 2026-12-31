import { routes } from "../vercel.json";

const dist = `${import.meta.dir}/../dist`;

/** Serves the built pages by the routes that Vercel will use. */
const server = Bun.serve({
  port: Number(process.env.PORT ?? 4173),
  async fetch(request) {
    const { pathname } = new URL(request.url);
    const headers = new Headers();
    for (const route of routes) {
      if (route.handle) {
        const file = Bun.file(dist + pathname);
        if (await file.exists()) return new Response(file, { headers });
        continue;
      }
      const match = new RegExp(`^${route.src}$`).exec(pathname);
      if (!match) continue;
      const fill = (text: string) => text.replace("$1", match[1] ?? "");
      for (const [key, value] of Object.entries(route.headers ?? {})) headers.set(key, fill(value));
      if (route.continue) continue;
      return new Response(route.dest && Bun.file(dist + fill(route.dest)), { status: route.status ?? 200, headers });
    }
    return new Response(null, { status: 404 });
  },
});

console.log(`${server.url}`);
