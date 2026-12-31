import { open, rm } from "node:fs/promises";
import {
  ApiError,
  DAY,
  deriveKey,
  HOUR,
  invalidRequest,
  keyedHash,
  rateLimited,
  receive,
  Slots,
  type Handler,
  type Route,
  type Service,
  type ServiceContext,
} from "@vextr/server-kit";
import { BLOB_TYPE, type BlobDescriptor } from "@vextr/service-client/wire";
import { authorize } from "./authorization";
import { BlobStore, type Blob } from "./blobStore";
import type { MediaConfig } from "./config";
import { receiveUpload } from "./receiveUpload";

const BLOB_PATH = /^\/([0-9a-f]{64})(\.[A-Za-z0-9]{1,16})?$/;

/** Bun buffers up to 2.5 MB for each upload that arrives faster than the disk takes it. */
const MAX_UPLOADS = 12;
const MAX_UPLOADS_PER_IP = 3;
/** Slower ones are cut off. 200 kbit/s. */
const MIN_UPLOAD_BYTES_PER_SECOND = 25_000;
const UPLOAD_GRACE_SECONDS = 10;

/** Bun buffers a few hundred kilobytes for each client that reads slowly. */
const MAX_DOWNLOADS = 100;
const MAX_DOWNLOADS_PER_IP = 10;
const CHUNK_BYTES = 64 * 1024;

/** Blossom: BUD-01, 11, 12 (delete only) and 13 (PUT only). */
export class Media implements Service {
  private readonly blobs: BlobStore;
  private readonly ownerKey: Uint8Array;
  private readonly uploads = new Slots(MAX_UPLOADS, MAX_UPLOADS_PER_IP);
  private readonly downloads = new Slots(MAX_DOWNLOADS, MAX_DOWNLOADS_PER_IP);

  constructor(
    private readonly config: MediaConfig,
    private readonly context: ServiceContext,
  ) {
    this.blobs = new BlobStore(context.db, config, context.clock, context.metrics);
    this.ownerKey = deriveKey(config.seed, "blob-owner");
  }

  cleanUp(): void {
    this.blobs.cleanUp();
  }

  route(path: string): Route | undefined {
    const [, sha256, extension] = BLOB_PATH.exec(path) ?? [];
    if (!sha256) return undefined;
    const GET: Handler = (request, ip) => this.download(request, ip, sha256);
    if (extension) return { name: "blob", methods: { GET } };
    return {
      name: "blob",
      methods: {
        GET,
        PUT: (request, ip) => this.upload(request, ip, sha256),
        DELETE: (request) => this.remove(request, sha256),
      },
    };
  }

  private download(request: Request, ip: string, sha256: string): Response {
    const blob = this.requireBlob(sha256);
    const path = this.blobs.path(sha256);
    const headers = {
      "Content-Type": BLOB_TYPE,
      "Content-Disposition": "attachment",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=86400, immutable",
      Sunset: new Date(this.blobs.expiresAt(blob) * 1000).toUTCString(),
    };
    // Bun sends no body for HEAD.
    if (request.method === "HEAD") return new Response(Bun.file(path), { headers });
    const release = this.downloads.take(ip);
    return new Response(whenOver(chunksOf(path), release), { headers });
  }

  private async upload(request: Request, ip: string, sha256: string): Promise<Response> {
    if (new URL(request.url).searchParams.has("url"))
      throw invalidRequest("This server does not fetch blobs from URLs");
    const { pubkey } = authorize(request, "upload", sha256, this.config.domain, this.context.clock());
    const size = this.checkHeaders(request.headers);
    return this.uploads.run(ip, async () => {
      this.countUpload(ip, size);
      return this.receive(request, { sha256, size, owner: this.ownerTag(sha256, pubkey) });
    });
  }

  private async receive(request: Request, upload: Omit<Blob, "uploadedAt">): Promise<Response> {
    const { sha256, size } = upload;
    const path = this.blobs.newUploadPath();
    const seconds = UPLOAD_GRACE_SECONDS + size / MIN_UPLOAD_BYTES_PER_SECOND;
    try {
      if ((await receiveUpload(receive(request, seconds), size, path)) !== sha256)
        throw new ApiError(409, "hash_mismatch", "Body does not have the sha256 of the path");
      const { blob, isNew } = this.blobs.add(path, upload);
      return Response.json(this.describe(blob), { status: isNew ? 201 : 200 });
    } finally {
      await rm(path, { force: true });
    }
  }

  private remove(request: Request, sha256: string): Response {
    const { pubkey } = authorize(request, "delete", sha256, this.config.domain, this.context.clock());
    const blob = this.requireBlob(sha256);
    if (blob.owner !== this.ownerTag(sha256, pubkey))
      throw new ApiError(403, "forbidden", "Only the uploader can delete a blob");
    this.blobs.delete(sha256);
    return new Response(null, { status: 204 });
  }

  private requireBlob(sha256: string): Blob {
    const blob = this.blobs.find(sha256);
    if (!blob) throw new ApiError(404, "not_found", "No such blob");
    return blob;
  }

  /** Returns the declared size, which `receiveUpload` then holds the body to. */
  private checkHeaders(headers: Headers): number {
    const type = headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    if (type !== undefined && type !== BLOB_TYPE)
      throw new ApiError(415, "unsupported_type", `Only ${BLOB_TYPE} is accepted`);
    const length = headers.get("content-length");
    if (length === null) throw new ApiError(411, "length_required", "Content-Length is required");
    const size = Number(length);
    if (!Number.isSafeInteger(size) || size <= 0) throw invalidRequest("Body must not be empty");
    const { maxBlobBytes } = this.config;
    if (size > maxBlobBytes)
      throw new ApiError(413, "too_large", `Blobs are limited to ${maxBlobBytes} bytes`);
    return size;
  }

  private countUpload(ip: string, size: number): void {
    const { rateLimits, ipHasher } = this.context;
    const { uploadsPerHour, bytesPerDay } = this.config;
    const network = ipHasher.hash(ip);
    const exceeded = rateLimits.take([
      { key: `upload:count:${network}`, max: uploadsPerHour, window: HOUR },
      { key: `upload:bytes:${network}`, max: bytesPerDay, window: DAY, amount: size },
    ]);
    if (exceeded) throw rateLimited("Too many uploads", exceeded.retryAfter);
  }

  private describe({ sha256, size, uploadedAt }: Blob): BlobDescriptor {
    const url = `https://${this.config.domain}/${sha256}.bin`;
    return { url, sha256, size, type: BLOB_TYPE, uploaded: uploadedAt };
  }

  private ownerTag(sha256: string, pubkey: string): string {
    return keyedHash(this.ownerKey, `${sha256}:${pubkey}`);
  }
}

async function* chunksOf(path: string): AsyncGenerator<Uint8Array> {
  const file = await open(path);
  try {
    while (true) {
      const { bytesRead, buffer } = await file.read(Buffer.allocUnsafeSlow(CHUNK_BYTES));
      if (bytesRead === 0) return;
      yield buffer.subarray(0, bytesRead);
    }
  } finally {
    await file.close();
  }
}

/** Bun can send a file by itself, but does not say when it is done. So the chunks pass through here. */
function whenOver(chunks: AsyncGenerator<Uint8Array>, tell: () => void): ReadableStream<Uint8Array> {
  return new ReadableStream(
    {
      async pull(controller) {
        try {
          const { done, value } = await chunks.next();
          if (!done) return controller.enqueue(value);
          controller.close();
        } catch (error) {
          controller.error(error);
        }
        tell();
      },
      async cancel() {
        tell();
        await chunks.return(undefined);
      },
    },
    { highWaterMark: 0 },
  );
}
