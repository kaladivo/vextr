import type { ErrorBody, ErrorCode } from "./wire/protocol";

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** An answer with an error status. Network failures stay whatever `fetch` throws. */
export class ServerError extends Error {
  override readonly name = "ServerError";

  readonly code: ErrorCode | "unknown";
  /** Lookups left, only with `quota_exceeded`. */
  readonly remaining: number | undefined;

  constructor(
    readonly server: string,
    readonly status: number,
    /** Empty when the server sent something else than our JSON. */
    body: Partial<ErrorBody>,
    /** Seconds. */
    readonly retryAfter?: number,
  ) {
    super(body.message ?? `HTTP ${status}`);
    this.code = body.error ?? "unknown";
    this.remaining = body.remaining;
  }
}

/** The server answered with something that must not be trusted. */
export class UntrustedAnswerError extends Error {
  override readonly name = "UntrustedAnswerError";

  constructor(
    readonly server: string,
    message: string,
  ) {
    super(`${server}: ${message}`);
  }
}

/** A server that never answers must not hold the app. */
export const ANSWER_TIMEOUT_MS = 20_000;
/** Enough for 5 MB over a bad connection. */
export const TRANSFER_TIMEOUT_MS = 4 * 60_000;
/** Until a download begins. A slow server is waited for, a silent one is not, because another one may have the file. */
const SILENCE_MS = 10_000;

export async function expectOk(server: string, response: Response): Promise<Response> {
  if (response.ok) return response;
  const body = (await response.json().catch(() => null)) as Partial<ErrorBody> | null;
  const seconds = Number(response.headers.get("retry-after"));
  // Below a second, a hostile server could make the app ask it without a pause.
  throw new ServerError(server, response.status, body ?? {}, seconds >= 1 ? seconds : undefined);
}

/** Stops as soon as there are more than `maxBytes`, because the size in the headers is only a promise. Null then. */
export async function readBytes(response: Response, maxBytes: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.length;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    parts.push(part.value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
}

/** Null when there is more than `maxBytes`. */
export function download(fetch: Fetch, url: string, maxBytes: number): Promise<Uint8Array<ArrayBuffer> | null> {
  return retryWhenBusy(async () => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    let timer = setTimeout(abort, SILENCE_MS);
    try {
      const response = await expectOk(new URL(url).hostname, await fetch(url, { signal: controller.signal }));
      clearTimeout(timer);
      timer = setTimeout(abort, TRANSFER_TIMEOUT_MS);
      return await readBytes(response, maxBytes);
    } finally {
      clearTimeout(timer);
    }
  });
}

/** Long enough to sit out a limit per minute once. */
const GIVE_UP_AFTER_MS = 120_000;

/** Repeats a request while the server refuses it with a short `Retry-After`. */
export async function retryWhenBusy<T>(request: () => Promise<T>): Promise<T> {
  const deadline = Date.now() + GIVE_UP_AFTER_MS;
  while (true) {
    try {
      return await request();
    } catch (error) {
      if (!(error instanceof ServerError) || error.status !== 429) throw error;
      // Spread out, or everyone who was refused together comes back together.
      const wait = (error.retryAfter ?? 5) * 1000 * (1 + Math.random() / 2);
      if (Date.now() + wait > deadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}
