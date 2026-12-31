import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { authorizationHeader } from "./wire/nostrEvent";
import { createPacer } from "./wire/pacer";
import { BLOB_TYPE, KIND_BLOSSOM_AUTH, type BlobDescriptor } from "./wire/protocol";
import { ANSWER_TIMEOUT_MS, download, expectOk, retryWhenBusy, ServerError, TRANSFER_TIMEOUT_MS, UntrustedAnswerError } from "./http";
import { resolveAddress, type ServerAddress } from "./address";
import { now, type Signer } from "./signer";

/** Some servers take only tokens of the last two minutes, so the clock may be wrong by about one. */
const DATED_BACK = 60;
const VALID_FOR = 10 * 60;
const HASH_CHUNK = 64 * 1024;

/** Works with any Blossom server that takes encrypted blobs and has BUD-13, not only with ours. */
export class BlossomClient {
  readonly domain: string;
  private readonly address: Required<ServerAddress>;

  /** `clockError` is how many seconds the clock of this device is behind. */
  constructor(
    address: ServerAddress,
    private readonly clockError = 0,
  ) {
    this.domain = address.domain;
    this.address = resolveAddress(address);
  }

  /** Use another key for each blob, so the server cannot group them, and the same one for `delete`. */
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

  async download(hash: string, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
    const data = await download(this.address.fetch, this.urlOf(hash), maxBytes);
    if (!data) throw new UntrustedAnswerError(this.domain, "sent too much");
    if ((await hashOf(data)) !== hash)
      throw new UntrustedAnswerError(this.domain, "sent a blob with another hash");
    return data;
  }

  /** Null when the server does not have it. `keptUntil` is in Unix seconds, and null when the server does not say it. */
  async find(hash: string): Promise<{ readonly keptUntil: number | null } | null> {
    try {
      // Browsers may answer from a cached download, even when the server no longer has the blob.
      const { headers } = await this.request(this.urlOf(hash), { method: "HEAD", cache: "no-store" });
      const sunset = Date.parse(headers.get("sunset") ?? "");
      return { keptUntil: Number.isNaN(sunset) ? null : Math.floor(sunset / 1000) };
    } catch (error) {
      if (error instanceof ServerError && error.status === 404) return null;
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
    const time = now() + this.clockError;
    const event = await key.signEvent({
      kind: KIND_BLOSSOM_AUTH,
      created_at: time - DATED_BACK,
      tags: [
        ["t", action],
        ["x", hash],
        ["server", this.domain],
        ["expiration", String(time + VALID_FOR)],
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
