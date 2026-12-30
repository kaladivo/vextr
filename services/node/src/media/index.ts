import type { Database } from "bun:sqlite";
import { rm } from "node:fs/promises";
import { DAY, HOUR, type Clock } from "../clock";
import type { MediaConfig } from "../config";
import { busy, Slots } from "../http/concurrency";
import { ApiError, invalidRequest, rateLimited } from "../http/errors";
import type { Route } from "../http/router";
import { keyedHash } from "../keys";
import type { Metrics } from "../metrics";
import { BLOB_TYPE, type BlobDescriptor } from "../shared/protocol";
import type { IpHasher } from "../store/ipHasher";
import type { RateLimits } from "../store/rateLimits";
import { authorize, unauthorized, type BlobAuthorization } from "./authorization";
import { BlobStore, type Blob } from "./blobStore";
import { receiveUpload } from "./receiveUpload";

const HASH = /^[0-9a-f]{64}$/;
const BLOB_PATH = /^\/([0-9a-f]{64})(\.[A-Za-z0-9]{1,16})?$/;

/** Bun buffers up to 2.5 MB for each upload that arrives faster than the disk takes it. */
const MAX_UPLOADS = 12;
const MAX_UPLOADS_PER_IP = 6;

export interface MediaServices {
  config: MediaConfig;
  stateDirectory: string;
  ownerKey: Uint8Array;
  db: Database;
  rateLimits: RateLimits;
  ipHasher: IpHasher;
  clock: Clock;
  metrics: Metrics;
  /** True when too many responses are being sent to start another download. */
  isOverloaded: () => boolean;
}

/** Blossom: BUD-01, 02, 11, 12 (delete only) and 13 (PUT only). */
export class Media {
  readonly blobs: BlobStore;
  private readonly uploads = new Slots(MAX_UPLOADS, MAX_UPLOADS_PER_IP);

  constructor(private readonly services: MediaServices) {
    const { db, stateDirectory, config, clock, metrics } = services;
    this.blobs = new BlobStore(db, stateDirectory, config, clock, metrics);
  }

  route(path: string): Route | undefined {
    if (path === "/upload")
      return {
        name: "upload",
        methods: { PUT: (request, ip) => this.upload(request, ip, claimedHash(request)) },
      };
    const [, sha256, extension] = BLOB_PATH.exec(path) ?? [];
    if (!sha256) return undefined;
    const GET = (): Response => this.download(sha256);
    if (extension) return { name: "blob", methods: { GET } };
    return {
      name: "blob",
      methods: {
        GET,
        PUT: (request, ip) => this.uploadTo(sha256, request, ip),
        DELETE: (request) => this.remove(request, sha256),
      },
    };
  }

  private download(sha256: string): Response {
    if (this.services.isOverloaded()) throw busy();
    const blob = this.requireBlob(sha256);
    // Bun answers HEAD and Range requests for a file by itself.
    return new Response(Bun.file(this.blobs.path(sha256)), {
      headers: {
        "Content-Type": BLOB_TYPE,
        "Content-Disposition": "attachment",
        "X-Content-Type-Options": "nosniff",
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, max-age=86400, immutable",
        Sunset: new Date(this.blobs.expiresAt(blob) * 1000).toUTCString(),
      },
    });
  }

  private uploadTo(sha256: string, request: Request, ip: string): Promise<Response> {
    if (new URL(request.url).searchParams.has("url"))
      throw invalidRequest("This server does not fetch blobs from URLs");
    const claimed = claimedHash(request);
    if (claimed !== undefined && claimed !== sha256)
      throw new ApiError(409, "hash_mismatch", "X-SHA-256 does not match the path");
    return this.upload(request, ip, sha256);
  }

  private async upload(request: Request, ip: string, claimed?: string): Promise<Response> {
    const { config, clock } = this.services;
    const authorization = authorize(request, "upload", config.domain, clock());
    if (claimed !== undefined && !authorization.covers(claimed))
      throw unauthorized("does not name this blob");
    const size = this.checkHeaders(request.headers);
    return this.uploads.run(ip, async () => {
      this.countUpload(ip, size);
      return this.receive(request, size, authorization, claimed);
    });
  }

  private async receive(
    request: Request,
    size: number,
    authorization: BlobAuthorization,
    claimed?: string,
  ): Promise<Response> {
    const path = this.blobs.newUploadPath();
    try {
      const sha256 = await receiveUpload(request.body, size, path);
      if (claimed !== undefined && claimed !== sha256)
        throw new ApiError(409, "hash_mismatch", "Body does not have the announced sha256");
      if (!authorization.covers(sha256)) throw unauthorized("does not name this blob");
      const owner = ownerTag(this.services.ownerKey, sha256, authorization.pubkey);
      const { blob, isNew } = this.blobs.add(path, { sha256, size, owner });
      return Response.json(this.describe(blob), { status: isNew ? 201 : 200 });
    } finally {
      await rm(path, { force: true });
    }
  }

  private remove(request: Request, sha256: string): Response {
    const { config, clock, ownerKey } = this.services;
    const authorization = authorize(request, "delete", config.domain, clock());
    if (!authorization.covers(sha256)) throw unauthorized("does not name this blob");
    const blob = this.requireBlob(sha256);
    if (blob.owner !== ownerTag(ownerKey, sha256, authorization.pubkey))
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
    if (size > this.services.config.maxBlobBytes)
      throw new ApiError(
        413,
        "too_large",
        `Blobs are limited to ${this.services.config.maxBlobBytes} bytes`,
      );
    return size;
  }

  private countUpload(ip: string, size: number): void {
    const { config, rateLimits, ipHasher } = this.services;
    const network = ipHasher.hash(ip);
    const exceeded = rateLimits.take([
      { key: `upload:count:${network}`, max: config.uploadsPerHour, window: HOUR },
      { key: `upload:bytes:${network}`, max: config.bytesPerDay, window: DAY, amount: size },
    ]);
    if (exceeded) throw rateLimited("Too many uploads", exceeded.retryAfter);
  }

  private describe({ sha256, size, uploadedAt }: Blob): BlobDescriptor {
    const url = `https://${this.services.config.domain}/${sha256}.bin`;
    return { url, sha256, size, type: BLOB_TYPE, uploaded: uploadedAt };
  }
}

const ownerTag = (key: Uint8Array, sha256: string, pubkey: string): string =>
  keyedHash(key, `${sha256}:${pubkey}`);

function claimedHash(request: Request): string | undefined {
  const value = request.headers.get("x-sha-256");
  if (value === null) return undefined;
  if (!HASH.test(value)) throw invalidRequest("X-SHA-256 must be lowercase hex");
  return value;
}
