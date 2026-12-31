import { computed, effect, signal, type Signal } from "@preact/signals-core";
import { base64 } from "@scure/base";
import { bytesToHex, hexToBytes, MAX_FILE_BYTES, type MediaFile } from "@vextr/core";
import { aesGcmDecrypt, aesGcmEncrypt, sha256 } from "@vextr/native-crypto";
import { BlossomClient, secretKeySigner } from "@vextr/service-client";
import type { LoadedPhoto } from "@/model/photos";
import { fail, succeed } from "@/model/outcome";
import type { Photo, PickedPhoto } from "@/model/shared";
import type { Device } from "./device/device";
import { isNetworkProblem } from "./directories";
import { createLoop } from "./reactive";
import type { State } from "./state";
import { rowId, type StoredPicture } from "./storage/tables";

const MAX_PIXELS = 100_000_000;
const PHOTO_SIZE = 1600;
const PORTRAIT_SIZE = 512;
/** Copies of each picture, so that one server may go away. */
const COPIES = 2;
const MAX_LOADED = 200;
/** The type comes from a stranger, and a browser would run other types as a page of this app. */
const DOWNLOAD_TIMEOUT = 60_000;
const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const LOADING: LoadedPhoto = { state: "loading" };

type Bytes = Uint8Array<ArrayBuffer>;

/** Pictures of mine on their way to the servers, and pictures of others on their way to the screen. */
export function createPhotos({ tables, settings, config }: State, device: Device) {
  const servers = computed(() => settings.shared.get("photoServers") ?? config.photoServers);
  const isTrusted = (url: string) => [...servers.value, ...config.photoServers].some((server) => hostOf(server) === hostOf(url));
  const files = new Map<string, MediaFile>();
  /** Pictures that are already here, by id. */
  const here = new Map<string, string>();
  const failed = signal<ReadonlySet<string>>(new Set());
  /** How the last upload to each server ended. */
  const states = signal<Readonly<Record<string, "connected" | "unreachable" | "error">>>({});

  function photoOf(file: MediaFile): Photo {
    const id = file.encryptedHash;
    files.set(id, file);
    return { id, width: file.width ?? 1, height: file.height ?? 1, blurhash: file.blurhash };
  }

  function photoFrom(id: string, { uri, ...picture }: StoredPicture): Photo {
    // The same id can get another picture, so the id says which one it is.
    const name = `${id} ${rowId(uri)}`;
    here.set(name, uri);
    return { id: name, ...picture };
  }

  // Mine

  async function clean(picked: PickedPhoto, size: number) {
    if (picked.width * picked.height > MAX_PIXELS) return fail("too large");
    const photo = await device.photos.clean(picked, size);
    if (!photo) return fail("unreadable");
    return photo.bytes.length > MAX_FILE_BYTES ? fail("too large") : succeed(photo);
  }

  async function encrypt(bytes: Bytes, about: Pick<MediaFile, "mimeType" | "width" | "height" | "blurhash">): Promise<MediaFile> {
    const [key, nonce] = [crypto.getRandomValues(new Uint8Array(32)), crypto.getRandomValues(new Uint8Array(12))];
    const encrypted = await aesGcmEncrypt(bytes, key, nonce);
    const encryptedHash = bytesToHex(await sha256(encrypted));
    return {
      key: bytesToHex(key),
      nonce: bytesToHex(nonce),
      encryptedHash,
      originalHash: bytesToHex(await sha256(bytes)),
      size: encrypted.length,
      urls: servers.value.slice(0, COPIES).map((server) => `${server}/${encryptedHash}.bin`),
      ...about,
    };
  }

  /** Encrypts it with a new key and starts the upload. */
  async function send(bytes: Bytes, about: Pick<MediaFile, "mimeType" | "width" | "height" | "blurhash">): Promise<MediaFile> {
    const file = await encrypt(bytes, about);
    tables._picture.put(rowId(file.encryptedHash), { file, uri: toDataUri(bytes, file.mimeType), uploads: [] });
    uploading.wake();
    return file;
  }

  async function add(picked: PickedPhoto) {
    const cleaned = await clean(picked, PHOTO_SIZE);
    if (!cleaned.ok) return cleaned;
    const { bytes, ...about } = cleaned.value;
    return succeed(await send(bytes, about));
  }

  /** Small enough to be kept with the account. */
  async function toPicture(picked: PickedPhoto) {
    const cleaned = await clean(picked, PORTRAIT_SIZE);
    if (!cleaned.ok) return cleaned;
    const { bytes, mimeType, width, height, blurhash } = cleaned.value;
    return succeed<StoredPicture>({ uri: toDataUri(bytes, mimeType), width, height, blurhash });
  }

  const pictureOf = (id: string) => tables._picture.get(rowId(id));

  async function upload(id: string): Promise<boolean> {
    const picture = pictureOf(id);
    if (!picture) return true;
    const { file, uri } = picture;
    const missing = file.urls.map((url) => new URL(url).origin).filter((server) => !picture.uploads.includes(server));
    const encrypted = new Uint8Array(await aesGcmEncrypt(fromDataUri(uri), hexToBytes(file.key), hexToBytes(file.nonce)));
    await Promise.all(
      missing.map(async (server) => {
        // A key for one upload, so that a server cannot tell which pictures belong together.
        const signer = secretKeySigner(crypto.getRandomValues(new Uint8Array(32)));
        const client = new BlossomClient({ domain: new URL(server).hostname, baseUrl: server });
        try {
          await client.upload(encrypted, signer);
          // Now, because one server is enough and the other may stay silent for long.
          tables._picture.change(rowId(id), { uploads: [...(pictureOf(id)?.uploads ?? []), server] });
          states.value = { ...states.peek(), [server]: "connected" };
        } catch (error) {
          states.value = { ...states.peek(), [server]: isNetworkProblem(error) ? "unreachable" : "error" };
        }
      }),
    );
    const done = pictureOf(id)?.uploads ?? [];
    const next = new Set(failed.peek());
    if (done.length === 0) next.add(id);
    else next.delete(id);
    failed.value = next;
    return done.length === file.urls.length;
  }

  const uploading = createLoop(async () => {
    const waiting = [...tables._picture.rows().values()].filter(({ file, uploads }) => uploads.length < file.urls.length);
    const results = [];
    // One after another, because a phone has little memory.
    for (const { file } of waiting) results.push(await upload(file.encryptedHash));
    return results.every(Boolean);
  }, { retry: 5000 });

  // Theirs

  const loaded = new Map<string, Signal<LoadedPhoto>>();
  const allowed = new Set<string>();

  function loadedOf(id: string): Signal<LoadedPhoto> {
    const known = loaded.get(id) ?? signal(LOADING);
    loaded.set(id, known);
    const uri = here.get(id) ?? pictureOf(id)?.uri ?? device.photos.find(id);
    if (uri && known.peek().state !== "ready") known.value = { state: "ready", uri };
    return known;
  }

  async function load(id: string) {
    const target = loadedOf(id);
    const file = files.get(id);
    const { state } = target.peek();
    if (!file || state === "ready" || busy.has(id)) return;
    const [first = ""] = file.urls;
    // The user allows the one server that was named, and no other.
    const urls = file.urls.filter((url) => isTrusted(url) || (allowed.has(id) && hostOf(url) === hostOf(first)));
    if (urls.length === 0) {
      target.value = { state: "asks first", server: hostOf(first) };
      return;
    }
    busy.add(id);
    target.value = LOADING;
    target.value = await download(id, file, urls);
    busy.delete(id);
    forgetOld();
  }
  const busy = new Set<string>();

  async function download(id: string, file: MediaFile, urls: readonly string[]): Promise<LoadedPhoto> {
    let reason: "offline" | "gone" | "damaged" = "gone";
    for (const url of urls) {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT) });
        if (!response.ok || Number(response.headers.get("content-length") ?? 0) > MAX_FILE_BYTES) continue;
        const encrypted = new Uint8Array(await response.arrayBuffer());
        const bytes = await decrypt(encrypted, file);
        if (bytes) return { state: "ready", uri: device.photos.keep(id, bytes, PICTURE_TYPES.find((type) => type === file.mimeType) ?? "image/jpeg") };
        reason = "damaged";
      } catch (error) {
        if (isNetworkProblem(error)) reason = "offline";
      }
    }
    return { state: "failed", reason };
  }

  function forgetOld() {
    for (const [id, { value }] of loaded) {
      if (loaded.size <= MAX_LOADED) return;
      if (value.state !== "ready" || watched.has(id)) continue;
      loaded.delete(id);
      device.photos.forget(id);
    }
  }
  /** How many components show it now. */
  const watched = new Map<string, number>();

  return {
    servers,
    failed,
    states,
    photoOf,
    photoFrom,
    /** Of a picture that was shown or added before. */
    fileOf: (id: string): MediaFile | null => pictureOf(id)?.file ?? files.get(id) ?? null,
    add,
    send,
    toPicture,
    pictureOf,
    loadedOf,
    /** Returns the end of it. */
    watch(id: string): () => void {
      watched.set(id, (watched.get(id) ?? 0) + 1);
      void load(id);
      return () => {
        const left = (watched.get(id) ?? 1) - 1;
        if (left > 0) watched.set(id, left);
        else watched.delete(id);
      };
    },
    allow(id: string) {
      allowed.add(id);
      void load(id);
    },
    retry: (id: string) => void load(id),
    retryUpload(id: string) {
      failed.value = new Set([...failed.peek()].filter((other) => other !== id));
      uploading.wake();
    },
    /** False on every device but the one that added it. */
    hasUploaded: (id: string) => (pictureOf(id)?.uploads.length ?? 0) > 0,
    start: () =>
      effect(() => {
        if ([...tables._picture.rows().values()].some(({ file, uploads }) => uploads.length < file.urls.length)) uploading.wake();
      }),
    stop() {
      uploading.stop();
      for (const memory of [files, here, loaded, allowed, watched, busy]) memory.clear();
      failed.value = new Set();
      device.photos.clear();
    },
  };
}
export type Photos = ReturnType<typeof createPhotos>;

async function decrypt(encrypted: Bytes, { key, nonce, encryptedHash, originalHash }: MediaFile): Promise<Bytes | null> {
  if (bytesToHex(await sha256(encrypted)) !== encryptedHash) return null;
  const bytes = await aesGcmDecrypt(encrypted, hexToBytes(key), hexToBytes(nonce)).catch(() => null);
  return bytes && bytesToHex(await sha256(bytes)) === originalHash ? new Uint8Array(bytes) : null;
}

const hostOf = (url: string) => new URL(url).host;
const toDataUri = (bytes: Uint8Array, mimeType: string) => `data:${mimeType};base64,${base64.encode(bytes)}`;
export const fromDataUri = (uri: string): Bytes => new Uint8Array(base64.decode(uri.slice(uri.indexOf(",") + 1)));
