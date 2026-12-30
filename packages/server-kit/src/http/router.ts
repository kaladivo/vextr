import { ApiError } from "./errors";

export type Handler = (request: Request, ip: string) => Response | Promise<Response>;

/** One recognised path. `name` is what metrics show, so it must not contain anything from the URL. */
export interface Route {
  name: string;
  methods: Partial<Record<"GET" | "POST" | "PUT" | "DELETE", Handler>>;
}

export function allowedMethods(route: Route): string {
  const methods = Object.keys(route.methods);
  if (route.methods.GET) methods.push("HEAD");
  return [...methods, "OPTIONS"].join(", ");
}

export function preflight(route: Route): Response {
  const methods = allowedMethods(route);
  return new Response(null, {
    status: 204,
    headers: {
      Allow: methods,
      "Access-Control-Allow-Methods": methods,
      // A wildcard does not cover Authorization, so it has to be named.
      "Access-Control-Allow-Headers": "Authorization, *",
      "Access-Control-Max-Age": "86400",
    },
  });
}

export function handlerFor(route: Route, method: string): Handler {
  const { GET, POST, PUT, DELETE } = route.methods;
  const handler = { GET, HEAD: GET, POST, PUT, DELETE }[method];
  if (!handler)
    throw new ApiError(405, "method_not_allowed", "Method not supported here", {
      allow: allowedMethods(route),
    });
  return handler;
}
