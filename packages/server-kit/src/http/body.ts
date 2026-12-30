import { ApiError, invalidRequest } from "./errors";

const MAX_JSON_BYTES = 64 * 1024;

export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  const tooLarge = new ApiError(413, "too_large", "Request body is too large");
  if (Number(request.headers.get("content-length")) > MAX_JSON_BYTES) throw tooLarge;

  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.length;
    if (size > MAX_JSON_BYTES) throw tooLarge;
    chunks.push(chunk);
  }

  const value = parse(Buffer.concat(chunks).toString("utf8"));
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
