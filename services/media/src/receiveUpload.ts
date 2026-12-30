import { open } from "node:fs/promises";
import { ApiError, invalidRequest } from "@vextr/server-kit";

/** Streams a body to disk and returns its hash. The caller removes the file in every case. */
export async function receiveUpload(
  body: ReadableStream<Uint8Array> | null,
  size: number,
  path: string,
): Promise<string> {
  const hasher = new Bun.CryptoHasher("sha256");
  const file = await open(path, "wx", 0o600);
  let received = 0;
  try {
    for await (const chunk of body ?? []) {
      received += chunk.length;
      if (received > size) throw new ApiError(413, "too_large", "Body exceeds Content-Length");
      hasher.update(chunk);
      await file.writeFile(chunk);
    }
    // Without it a power cut after the rename could leave an empty blob under a valid name.
    await file.sync();
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError")
      throw invalidRequest("Upload was interrupted");
    throw error;
  } finally {
    await file.close();
  }
  if (received !== size) throw invalidRequest("Body is shorter than Content-Length");
  return hasher.digest("hex");
}
