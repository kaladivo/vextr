import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { authorizationHeader } from "./wire/nostrEvent";
import { createPacer } from "./wire/pacer";
import { BLOB_TYPE, KIND_BLOSSOM_AUTH, type BlobDescriptor } from "./wire/protocol";
import { ANSWER_TIMEOUT_MS, expectOk, retryWhenBusy, ServerError, UntrustedAnswerError } from "./http";
import { resolveAddress, type ServerAddress } from "./address";
import { now, type Signer } from "./signer";

/** A token is valid this long before and after now, because the clocks of phones can be wrong. */
const CLOCK_MARGIN = 10 * 60;
/** Enough for 5 MB over a bad connection. */
const TRANSFER_TIMEOUT_MS = 4 * 60_000;
const HASH_CHUNK = 64 * 1024;

/** Works with any Blossom server that takes encrypted blobs and has BUD-13, not only with ours. */
export class BlossomClient {
  readonly domain: string;
  private readonly address: Required<ServerAddress>;

  constructor(address: ServerAddress) {
    this.domain = address.domain;
    this.address = resolveAddress(address);
  }

  /** Use a fresh key per blob, so the server cannot group them, and keep it for `delete`. */
  async upload(data: Uint8Array<ArrayBuffer>, key: Signer): Promise<BlobDescriptor> {
    const hash = await hashOf(data);
    const init = {
      method: "PUT",
      headers: {
        Authorization: await this.authorize("upload", hash, key),
        "Content-Type": BLOB_TYPE,
      },
      body: data,
    };
    const response = await this.request(
      `${this.address.baseUrl}/${hash}`,
      init,
      TRANSFER_TIMEOUT_MS,
    );
    const blob = (await response.json()) as BlobDescriptor;
    if (blob.sha256 !== hash) throw new UntrustedAnswerError(this.domain, "stored something else");
    return blob;
  }

  async download(hash: string): Promise<Uint8Array<ArrayBuffer>> {
    const response = await this.request(this.urlOf(hash), {}, TRANSFER_TIMEOUT_MS);
    const data = new Uint8Array(await response.arrayBuffer());
    if ((await hashOf(data)) !== hash)
      throw new UntrustedAnswerError(this.domain, "sent a blob with another hash");
    return data;
  }

  async has(hash: string): Promise<boolean> {
    try {
      // Browsers may answer from a cached download, even when the server no longer has the blob.
      await this.request(this.urlOf(hash), { method: "HEAD", cache: "no-store" });
      return true;
    } catch (error) {
      if (error instanceof ServerError && error.status === 404) return false;
      throw error;
    }
  }

  async delete(hash: string, key: Signer): Promise<void> {
    await this.request(`${this.address.baseUrl}/${hash}`, {
      method: "DELETE",
      headers: { Authorization: await this.authorize("delete", hash, key) },
    });
  }

  urlOf(hash: string): string {
    return `${this.address.baseUrl}/${hash}.bin`;
  }

  private request(url: string, init: RequestInit, timeoutMs = ANSWER_TIMEOUT_MS) {
    return retryWhenBusy(async () => {
      const signal = AbortSignal.timeout(timeoutMs);
      return expectOk(this.domain, await this.address.fetch(url, { ...init, signal }));
    });
  }

  private async authorize(action: "upload" | "delete", hash: string, key: Signer): Promise<string> {
    const event = await key.signEvent({
      kind: KIND_BLOSSOM_AUTH,
      created_at: now() - CLOCK_MARGIN,
      tags: [
        ["t", action],
        ["x", hash],
        ["server", this.domain],
        ["expiration", String(now() + CLOCK_MARGIN)],
      ],
      content: action === "upload" ? "Upload blob" : "Delete blob",
    });
    // Blossom wants base64url.
    return authorizationHeader(event).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  }
}

async function hashOf(data: Uint8Array): Promise<string> {
  const pace = createPacer(8);
  const hasher = sha256.create();
  for (let start = 0; start < data.length; start += HASH_CHUNK) {
    hasher.update(data.subarray(start, start + HASH_CHUNK));
    await pace();
  }
  return bytesToHex(hasher.digest());
}
