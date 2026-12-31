import { gcm } from "@noble/ciphers/aes.js";
import { sha256 } from "@noble/hashes/sha2.js";
import type { Tag } from "./event";
import { readWebUrl } from "./net/url";
import { check, readHex, readIntText, readText } from "./parse";
import { bytesToHex, hexToBytes, randomBytes, type Hex } from "./secp";

/** The key of an encrypted file and what is needed to check it. Travels only inside gift wraps. */
export type FileKey = {
  readonly key: Hex;
  readonly nonce: Hex;
  /** SHA-256 of the encrypted bytes, which is the name of the blob on Blossom. */
  readonly encryptedHash: Hex;
  readonly originalHash: Hex;
  /** Size of the encrypted bytes. */
  readonly size: number;
};

export type MediaFile = FileKey & {
  /** Copies of the same blob, first choice first. */
  readonly urls: readonly string[];
  readonly mimeType: string;
  readonly width: number | null;
  readonly height: number | null;
  readonly blurhash: string | null;
};

const MAX_URLS = 3;
/** Of the encrypted bytes. Receivers drop messages with larger files. */
export const MAX_FILE_BYTES = 5_000_000;

/** AES-256-GCM with a fresh key and nonce. The result ends with the 16-byte tag, as other NIP-17 clients expect. */
export function encryptFile(original: Uint8Array): { readonly encrypted: Uint8Array; readonly file: FileKey } {
  const key = randomBytes(32);
  const nonce = randomBytes(12);
  const encrypted = gcm(key, nonce).encrypt(original);
  const file = {
    key: bytesToHex(key),
    nonce: bytesToHex(nonce),
    encryptedHash: bytesToHex(sha256(encrypted)),
    originalHash: bytesToHex(sha256(original)),
    size: encrypted.length,
  };
  return { encrypted, file };
}

/** Null when the bytes are not exactly the file that was sent. */
export function decryptFile(encrypted: Uint8Array, file: FileKey): Uint8Array | null {
  if (bytesToHex(sha256(encrypted)) !== file.encryptedHash) return null;
  try {
    const original = gcm(hexToBytes(file.key), hexToBytes(file.nonce)).decrypt(encrypted);
    return bytesToHex(sha256(original)) === file.originalHash ? original : null;
  } catch {
    return null;
  }
}

/** NIP-17 and NIP-94 name the MIME type differently. */
type TypeTag = "file-type" | "m";

/** Tag names of NIP-17 kind 15, except that the first URL is the content of such a rumor. */
export function fileTags(file: MediaFile, typeTag: TypeTag = "file-type"): Tag[] {
  const { width, height } = file;
  return [
    [typeTag, file.mimeType],
    ["encryption-algorithm", "aes-gcm"],
    ["decryption-key", file.key],
    ["decryption-nonce", file.nonce],
    ["x", file.encryptedHash],
    ["ox", file.originalHash],
    ["size", String(file.size)],
    ...(width && height ? [["dim", `${width}x${height}`]] : []),
    ...(file.blurhash ? [["blurhash", file.blurhash]] : []),
    ...file.urls.slice(1, MAX_URLS).map((url) => ["fallback", url]),
  ];
}

export function readFile(url: string | undefined, tags: readonly Tag[], typeTag: TypeTag = "file-type"): MediaFile {
  const value = (name: string) => tags.find(([key]) => key === name)?.[1];
  const [, width, height] = /^(\d{1,5})x(\d{1,5})$/.exec(value("dim") ?? "") ?? [];
  const blurhash = value("blurhash");
  check(value("encryption-algorithm") === "aes-gcm", "encryption");
  return {
    urls: [url, ...tags.flatMap(([key, fallback]) => (key === "fallback" ? [fallback] : []))]
      .slice(0, MAX_URLS)
      .map(readWebUrl),
    mimeType: readText(value(typeTag), "file type", 100),
    key: readHex(value("decryption-key"), "file key"),
    nonce: readHex(value("decryption-nonce"), "file nonce", 12),
    encryptedHash: readHex(value("x"), "x"),
    originalHash: readHex(value("ox"), "ox"),
    size: readIntText(value("size"), "size", 1, MAX_FILE_BYTES),
    width: width ? Number(width) : null,
    height: height ? Number(height) : null,
    blurhash: blurhash === undefined ? null : readText(blurhash, "blurhash", 100),
  };
}

/** One file in one tag, in the shape of NIP-92: `["imeta", "url https://…", "x …"]`. */
export function fileToImeta(file: MediaFile): Tag {
  return ["imeta", `url ${file.urls[0] ?? ""}`, ...fileTags(file, "m").map((pair) => pair.join(" "))];
}

export function readImeta(tag: Tag): MediaFile {
  const pairs = tag.slice(1).map((item) => {
    const space = item.indexOf(" ");
    return [item.slice(0, space), item.slice(space + 1)];
  });
  return readFile(pairs.find(([name]) => name === "url")?.[1], pairs, "m");
}
