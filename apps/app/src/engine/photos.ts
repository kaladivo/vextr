import { computed, effect, signal, type ReadonlySignal, type Signal } from "@preact/signals-core";
import { base64 } from "@scure/base";
import { bytesToHex, DAY, hexToBytes, MAX_FILE_BYTES, unixNow, type MediaFile } from "@vextr/core";
import { aesGcmDecrypt, aesGcmEncrypt, sha256 } from "@vextr/native-crypto";
import { BlossomClient, download, readBytes, secretKeySigner, ServerError } from "@vextr/service-client";
import type { LoadedPhoto } from "@/model/photos";
import { fail, succeed } from "@/model/outcome";
import type { Photo, PickedPhoto } from "@/model/shared";
import type { Device } from "./device/device";
import { isNetworkProblem } from "./directories";
import type { OffersState } from "./offersState";
import { createQueue } from "./queue";
import { createLoop } from "./reactive";
import type { State } from "./state";
import { rowId, type RowOf, type StoredPicture } from "./storage/tables";

const MAX_PIXELS = 100_000_000;
const PHOTO_SIZE = 1600;
const PORTRAIT_SIZE = 512;
/** Copies of each picture, so that one server may go away. */
const COPIES = 2;
const MAX_LOADED = 200;
/** Servers take only some transfers at once from one address. */
const MAX_LOADING = 4;
/** Before the server deletes it. An offer can live for 28 days after the next look a week later, and a try may fail. */
const PROLONG_BEFORE = 45 * DAY;
/** A server that refuses or is gone for so long is not asked again. */
const DELETE_FOR = 30 * DAY;
/** The type comes from a stranger, and a browser would run other types as a page of this app. */
const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const LOADING: LoadedPhoto = { state: "loading" };

type Bytes = Uint8Array<ArrayBuffer>;

/** Pictures of mine on their way to the servers, and pictures of others on their way to the screen. */
export function createPhotos({ tables, settings, config, keys }: State, { mine }: OffersState, device: Device, clockError: ReadonlySignal<number | null>) {
  const urlNow = (url: string) => {
    const { origin } = new URL(url);
    return url.replace(origin, config.movedPhotoServers[origin] ?? origin);
  };
  const serverOf = (url: string) => new URL(urlNow(url)).origin;
  const servers = computed(() => [...new Set((settings.shared.get("photoServers") ?? config.photoServers).map(urlNow))]);
  const isTrusted = (url: string) => [...servers.value, ...config.photoServers].some((server) => hostOf(server) === hostOf(url));
  const files = new Map<string, MediaFile>();
  /** Pictures that are already here, by id. */
  const here = new Map<string, string>();
  /** Not on any server after the last try. */
  const missed = signal<ReadonlySet<string>>(new Set());
  const failed = computed((): ReadonlySet<string> => {
    const refused = [...tables._picture.rows().values()].filter((picture) => picture.uploads.length === 0 && missingIn(picture).length === 0);
    return new Set([...missed.value, ...refused.map(({ file }) => file.encryptedHash)]);
  });
  /** How the last upload to each server ended. */
  const states = signal<Readonly<Record<string, "connected" | "unreachable" | "refused" | "error">>>({});
  const clientOf = (server: string) => new BlossomClient({ domain: new URL(server).hostname, baseUrl: server }, clockError.peek() ?? 0);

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
  /** The same one for the upload and the deletion, and another one for each picture. */
  const signerOf = (hash: string) => secretKeySigner(keys.photo(hash).sk);
  const missingIn = ({ file, uploads, refused }: RowOf<"_picture">) =>
    file.urls.map(serverOf).filter((server) => !uploads.includes(server) && !refused?.includes(server));
  const isWaiting = (picture: RowOf<"_picture">) => missingIn(picture).length > 0 && !tables._discarded.get(picture.id);

  const encryptedOf = async ({ file, uri }: Pick<RowOf<"_picture">, "file" | "uri">) =>
    new Uint8Array(await aesGcmEncrypt(fromDataUri(uri), hexToBytes(file.key), hexToBytes(file.nonce)));

  /** By picture and server. */
  const inFlight = new Set<string>();

  /** Ends when one server has it. That is enough for readers, and the other may stay silent for long. */
  async function upload(id: string) {
    const picture = pictureOf(id);
    if (!picture) return;
    const missing = missingIn(picture).filter((server) => !inFlight.has(`${id} ${server}`));
    if (missing.length === 0) return;
    const encrypted = await encryptedOf(picture);
    await Promise.any(missing.map((server) => uploadTo(server, id, encrypted))).catch(() => {});
    const next = new Set(missed.peek());
    if (pictureOf(id)?.uploads.length === 0) next.add(id);
    else next.delete(id);
    missed.value = next;
  }

  async function uploadTo(server: string, id: string, encrypted: Bytes) {
    inFlight.add(`${id} ${server}`);
    try {
      await clientOf(server).upload(encrypted, signerOf(id));
      // It was given up while it was on its way.
      const discarded = tables._discarded.get(rowId(id));
      if (discarded) tables._discarded.change(discarded.id, { servers: [...discarded.servers, server] });
      tables._picture.change(rowId(id), { uploads: [...(pictureOf(id)?.uploads ?? []), server] });
      states.value = { ...states.peek(), [server]: "connected" };
    } catch (error) {
      const refuses = isRefusal(error);
      states.value = { ...states.peek(), [server]: isNetworkProblem(error) ? "unreachable" : refuses ? "refused" : "error" };
      // A server may also refuse because of the time, until the right one is known.
      if (refuses && clockError.peek() !== null) tables._picture.change(rowId(id), { refused: [...(pictureOf(id)?.refused ?? []), server] });
      throw error;
    } finally {
      inFlight.delete(`${id} ${server}`);
    }
  }

  const waitingPictures = () => [...tables._picture.rows().values()].filter(isWaiting);
  const uploading = createLoop(async () => {
    // One after another, because a phone has little memory.
    for (const { file } of waitingPictures()) await upload(file.encryptedHash);
    return waitingPictures().length === 0;
  }, { retry: 5000 });

  /** Deletes pictures of mine from the servers. */
  function discard(given: readonly MediaFile[]) {
    const at = unixNow();
    for (const { encryptedHash: hash, urls } of given) tables._discarded.put(rowId(hash), { hash, servers: urls.map(serverOf), at });
  }

  /** Another device of mine may have put it back into an offer. */
  const isInUse = (hash: string) =>
    [...mine.peek().values()].some(({ offer }) => offer.status !== "ended" && offer.images.some(({ encryptedHash }) => encryptedHash === hash));

  const waitingDeletions = () => [...tables._discarded.rows().values()].filter(({ servers: left }) => left.length > 0);
  const deleting = createLoop(async () => {
    await Promise.all(waitingDeletions().map((picture) => deleteInTurn(() => deletePicture(picture))));
    return waitingDeletions().length === 0;
  }, { retry: 5000 });
  const deleteInTurn = createQueue(MAX_LOADING);

  async function deletePicture({ id, hash, servers: holders, at }: RowOf<"_discarded">) {
    if (isInUse(hash)) return tables._discarded.remove(id);
    const answers = await Promise.all(holders.map((server) => clientOf(urlNow(server)).delete(hash, signerOf(hash)).then(() => true, isGone)));
    const left = at < unixNow() - DELETE_FOR ? [] : holders.filter((_, i) => !answers[i]);
    // Writing wakes the loop at once, so only after progress.
    if (left.length === holders.length) return;
    // An upload that ended in the meantime may have added its server.
    const added = tables._discarded.get(id)?.servers.slice(holders.length) ?? [];
    tables._discarded.change(id, { servers: [...left, ...added] });
  }

  /** Servers delete what is old, and an offer can live longer. Another device of mine may have deleted a picture, too. */
  async function prolong(used: readonly MediaFile[]) {
    // One after another, because nobody waits for it.
    for (const file of used) await prolongOne(file).catch(() => {});
  }

  async function prolongOne({ encryptedHash: hash, urls }: MediaFile) {
    const picture = pictureOf(hash);
    if (picture && isWaiting(picture)) return;
    const copies = await Promise.all(
      urls.map(async (url) => {
        const server = serverOf(url);
        const client = clientOf(server);
        return { server, client, found: await client.find(hash).catch(() => "unknown" as const) };
      }),
    );
    const isEnding = ({ found }: (typeof copies)[number]) =>
      found === null || (found !== "unknown" && found.keptUntil !== null && found.keptUntil < unixNow() + PROLONG_BEFORE);
    const old = copies.filter((copy) => isEnding(copy) && !picture?.refused?.includes(copy.server));
    if (old.length === 0) return;
    const holders = copies.filter(({ found }) => found !== null);
    const encrypted = picture ? await encryptedOf(picture) : await Promise.any(holders.map(({ client }) => client.download(hash, MAX_FILE_BYTES)));
    for (const { client } of old) await client.upload(encrypted, signerOf(hash)).catch(() => {});
  }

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

  async function load(id: string, profile?: string) {
    const target = loadedOf(id);
    const file = files.get(id);
    const { state } = target.peek();
    if (state === "ready" || busy.has(id)) return;
    if (profile) return loadPicture(id, target, profilesInTurn, () => loadProfile(id, profile));
    if (!file) return;
    const named = file.urls.map(urlNow);
    const [first = ""] = named;
    // The user allows the one server that was named, and no other.
    const urls = named.filter((url) => isTrusted(url) || (allowed.has(id) && hostOf(url) === hostOf(first)));
    if (urls.length === 0) {
      target.value = { state: "asks first", server: hostOf(first) };
      return;
    }
    await loadPicture(id, target, loadInTurn, () => loadFrom(urls, id, file));
  }

  async function loadPicture(id: string, target: Signal<LoadedPhoto>, queue: ReturnType<typeof createQueue>, read: () => Promise<LoadedPhoto>) {
    busy.add(id);
    target.value = LOADING;
    target.value = await queue(read);
    busy.delete(id);
    forgetOld();
  }
  const busy = new Set<string>();
  const loadInTurn = createQueue(MAX_LOADING);
  const profilesInTurn = createQueue(MAX_LOADING);

  async function loadProfile(id: string, url: string): Promise<LoadedPhoto> {
    if (!watched.has(id)) return LOADING;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch(url, { signal: controller.signal, credentials: "omit", redirect: "error", referrerPolicy: "no-referrer" });
      const type = response.headers.get("content-type")?.split(";")[0]?.toLowerCase();
      if (response.ok && type && PICTURE_TYPES.includes(type)) {
        const bytes = await readBytes(response, MAX_FILE_BYTES);
        if (bytes && watched.has(id)) return { state: "ready", uri: device.photos.keep(id, bytes, type) };
      }
      return { state: "failed", reason: "damaged" };
    } catch {
      return { state: "failed", reason: "offline" };
    } finally {
      clearTimeout(timer);
      controller.abort();
    }
  }

  async function loadFrom(urls: readonly string[], id: string, file: MediaFile): Promise<LoadedPhoto> {
    let reason: "offline" | "gone" | "damaged" = "gone";
    for (const url of urls) {
      try {
        const encrypted = await download(fetch, url, MAX_FILE_BYTES);
        const bytes = encrypted && (await decrypt(encrypted, file));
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
    watch(id: string, profile?: string): () => void {
      watched.set(id, (watched.get(id) ?? 0) + 1);
      void load(id, profile);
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
      missed.value = new Set([...missed.peek()].filter((other) => other !== id));
      tables._picture.change(rowId(id), { refused: null });
      uploading.wake();
    },
    /** False on every device but the one that added it. */
    hasUploaded: (id: string) => (pictureOf(id)?.uploads.length ?? 0) > 0,
    /** Every picture of mine is on a server, or none takes it. */
    isUploaded: computed(() => waitingPictures().every(({ uploads }) => uploads.length > 0)),
    discard,
    prolong,
    /** No server has a picture that was given up. */
    isDiscarded: computed(() => waitingDeletions().length === 0),
    start: () =>
      effect(() => {
        if (waitingPictures().length > 0) uploading.wake();
        if (waitingDeletions().length > 0) deleting.wake();
      }),
    stop() {
      uploading.stop();
      deleting.stop();
      for (const memory of [files, here, loaded, allowed, watched, busy, inFlight]) memory.clear();
      missed.value = new Set();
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
/** Another try gets the same answer. */
const isRefusal = (error: unknown) => error instanceof ServerError && error.status < 500 && ![408, 429].includes(error.status);
/** Or the server deletes nothing. A wrong clock is worth another try. */
const isGone = (error: unknown) => isRefusal(error) && (error as ServerError).status !== 401;
const toDataUri = (bytes: Uint8Array, mimeType: string) => `data:${mimeType};base64,${base64.encode(bytes)}`;
export const fromDataUri = (uri: string): Bytes => new Uint8Array(base64.decode(uri.slice(uri.indexOf(",") + 1)));
