import { Invalid, parsed, readFields, readJson, type Fields } from "../parse";
import { cleanText } from "./message";
import type { RelayUrl } from "./url";

export type RelayLimits = {
  readonly maxMessageLength: number;
  readonly maxSubscriptions: number;
  /** Unknown when the relay does not declare it. Then paging goes on until a page is empty. */
  readonly maxLimit?: number;
};

export type RelayInfo = {
  readonly name: string;
  readonly software: string;
  readonly supportedNips: readonly number[];
  readonly limits: RelayLimits;
};

/** Low enough for every relay we tested. */
export const DEFAULT_LIMITS: RelayLimits = { maxMessageLength: 65_536, maxSubscriptions: 20 };

const MAX_DOCUMENT = 65_536;

export function parseRelayInfo(text: string): RelayInfo | null {
  return parsed(() => {
    const fields = readFields(readJson(text, "relay info"), "relay info");
    const limitation = fields.limitation === undefined ? {} : readFields(fields.limitation, "limitation");
    const nips = Array.isArray(fields.supported_nips) ? fields.supported_nips.slice(0, 200) : [];
    return {
      name: cleanText(fields.name),
      software: cleanText(fields.software),
      supportedNips: nips.filter((nip) => Number.isSafeInteger(nip)),
      limits: readLimits(limitation),
    };
  });
}

function readLimits(fields: Fields): RelayLimits {
  return {
    maxMessageLength: positive(fields.max_message_length) ?? DEFAULT_LIMITS.maxMessageLength,
    maxSubscriptions: positive(fields.max_subscriptions) ?? DEFAULT_LIMITS.maxSubscriptions,
    maxLimit: positive(fields.max_limit),
  };
}

function positive(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

/** The NIP-11 document, or null when the relay has none or does not answer in time. */
export async function fetchRelayInfo(relay: RelayUrl, timeoutMs = 8_000): Promise<RelayInfo | null> {
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), timeoutMs);
  try {
    const response = await fetch(relay.replace(/^ws/, "http"), {
      headers: { Accept: "application/nostr+json" },
      signal: abort.signal,
    });
    return response.ok ? parseRelayInfo(await readShort(response)) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
    abort.abort();
  }
}

async function readShort(response: Response): Promise<string> {
  // React Native's own fetch has no body stream. There only the timeout limits the size.
  if (!response.body) return response.text();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    text += decoder.decode(part.value, { stream: true });
    if (text.length > MAX_DOCUMENT) throw new Invalid("relay info size");
  }
  return text;
}
