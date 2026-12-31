import { ApiError, invalidRequest } from "./errors";

/** A lookup of 100 contacts has about 5 kB. */
const MAX_JSON_BYTES = 16 * 1024;
const JSON_SECONDS = 10;

/** The chunks of a body. All of it has to arrive in time, or slow clients could fill the server. */
export async function* receive(request: Request, seconds: number): AsyncGenerator<Uint8Array> {
  const reader = request.body?.getReader();
  if (!reader) return;
  let isLate = false;
  const timer = setTimeout(() => {
    isLate = true;
    void reader.cancel();
  }, seconds * 1000);
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (isLate) throw new ApiError(408, "too_slow", "The request took too long to arrive");
      if (done) return;
      yield value;
    }
  } finally {
    clearTimeout(timer);
  }
}

export async function readBody(request: Request): Promise<Uint8Array> {
  const tooLarge = new ApiError(413, "too_large", "Request body is too large");
  if (Number(request.headers.get("content-length")) > MAX_JSON_BYTES) throw tooLarge;

  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of receive(request, JSON_SECONDS)) {
    size += chunk.length;
    if (size > MAX_JSON_BYTES) throw tooLarge;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function parseJsonObject(body: Uint8Array): Record<string, unknown> {
  const value = parse(new TextDecoder().decode(body));
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw invalidRequest("Body must be a JSON object");
  return value as Record<string, unknown>;
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw invalidRequest("Body is not valid JSON");
  }
}
