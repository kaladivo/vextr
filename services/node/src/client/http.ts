import type { ErrorBody, ErrorCode } from "../shared/protocol";

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** An answer with an error status. Network failures stay whatever `fetch` throws. */
export class ServerError extends Error {
  override readonly name = "ServerError";

  constructor(
    readonly server: string,
    readonly status: number,
    readonly code: ErrorCode | "unknown",
    message: string,
    /** Seconds. */
    readonly retryAfter: number | undefined,
    /** Lookups left, only with `quota_exceeded`. */
    readonly remaining: number | undefined,
  ) {
    super(message);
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

export async function expectOk(server: string, response: Response): Promise<Response> {
  if (response.ok) return response;
  const body = (await response.json().catch(() => null)) as Partial<ErrorBody> | null;
  throw new ServerError(
    server,
    response.status,
    body?.error ?? "unknown",
    body?.message ?? `HTTP ${response.status}`,
    Number(response.headers.get("retry-after")) || undefined,
    body?.remaining,
  );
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
