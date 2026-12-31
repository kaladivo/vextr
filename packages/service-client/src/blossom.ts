import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { toBase64 } from "./wire/encoding";
import { createPacer } from "./wire/pacer";
import { BLOB_TYPE, KIND_BLOSSOM_AUTH, type BlobDescriptor } from "./wire/protocol";
import { expectOk, retryWhenBusy, ServerError, UntrustedAnswerError } from "./http";
import { resolveAddress, type ServerAddress } from "./address";
import { now, type Signer } from "./signer";

const AUTH_LIFETIME = 5 * 60;
/** Servers refuse tokens from the future, and phone clocks can be ahead. */
const CLOCK_MARGIN = 60;
const HASH_CHUNK = 64 * 1024;
/** For a whole picture over a slow connection. */
const TRANSFER_TIMEOUT_MS = 60_000;

/** Works with any Blossom server that takes encrypted blobs, not only with ours. */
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
    const response = await this.request(`${this.address.baseUrl}/upload`, {
      method: "PUT",
      headers: {
        Authorization: await this.authorize("upload", hash, key),
        "Content-Type": BLOB_TYPE,
        "X-SHA-256": hash,
      },
      body: data,
    });
    const blob = (await response.json()) as BlobDescriptor;
    if (blob.sha256 !== hash) throw new UntrustedAnswerError(this.domain, "stored something else");
    return blob;
  }

  async download(hash: string): Promise<Uint8Array<ArrayBuffer>> {
    const response = await this.request(this.urlOf(hash));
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

  private request(url: string, init?: RequestInit): Promise<Response> {
    return retryWhenBusy(async () => {
      const signal = AbortSignal.timeout(TRANSFER_TIMEOUT_MS);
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
        ["expiration", String(now() + AUTH_LIFETIME)],
      ],
      content: action === "upload" ? "Upload blob" : "Delete blob",
    });
    const base64 = toBase64(utf8ToBytes(JSON.stringify(event)));
    return `Nostr ${base64.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")}`;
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
