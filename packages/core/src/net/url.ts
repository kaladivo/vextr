import { check, parsed, readText } from "../parse";

/** Normalised: lowercase host, no default port, no trailing slash. Equal relays have equal strings. */
export type RelayUrl = string;

let localHosts: readonly string[] = [];

/**
 * For tests and development builds: also accepts `ws://` and `http://` on this machine and on `host`. Null forbids it
 * again. Addresses come from strangers, who could otherwise make the app talk to other programs near the reader.
 */
export function allowLocalServers(host: string | null = "localhost"): void {
  localHosts = host === null ? [] : ["localhost", "127.0.0.1", host];
}

/** Encrypted, or on a host that is allowed without it. */
function isSafe(url: URL): boolean {
  if (url.protocol === "wss:" || url.protocol === "https:") return true;
  return localHosts.includes(url.hostname);
}

/** Accepts only `wss://`. */
export function parseRelayUrl(value: unknown): RelayUrl | null {
  return parsed(() => {
    const url = toUrl(readText(value, "relay url", 256).trim());
    check(url !== null && /^wss?:$/.test(url.protocol) && isSafe(url), "relay url");
    check(url.hostname !== "" && url.username === "" && url.password === "", "relay url");
    return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, "")}${url.search}`;
  });
}

/** Accepts only `https://`. */
export function readWebUrl(value: unknown): string {
  const text = readText(value, "url", 500);
  const url = toUrl(text);
  check(url !== null && !/\s/.test(text) && /^https?:$/.test(url.protocol) && isSafe(url), "url");
  return text;
}

function toUrl(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}
