import { expect, test } from "bun:test";
import { decryptFile, encryptFile, geohashCell, geohashCenter } from "../src/index";
import { isGeohashCell } from "../src/geohash";
import { fileTags, fileToImeta, readFile, readImeta } from "../src/media";
import { photo } from "./fixtures";

const original = new Uint8Array(100_000).map((_, i) => i % 251);

test("encrypts so that WebCrypto and other clients can read it", async () => {
  const { encrypted, file } = encryptFile(original);
  expect(decryptFile(encrypted, file)).toEqual(original);
  const key = await crypto.subtle.importKey("raw", Buffer.from(file.key, "hex"), "AES-GCM", false, ["decrypt"]);
  const iv = Buffer.from(file.nonce, "hex");
  expect(new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, encrypted.slice()))).toEqual(
    original,
  );
});

test("every file has its own key and nonce", () => {
  const [a, b] = [encryptFile(original).file, encryptFile(original).file];
  expect(a.key === b.key || a.nonce === b.nonce || a.encryptedHash === b.encryptedHash).toBe(false);
});

test("detects tampering", () => {
  const { encrypted, file } = encryptFile(original);
  expect(decryptFile(encrypted.with(5, (encrypted[5] ?? 0) ^ 1), file)).toBeNull();
  expect(decryptFile(encrypted.subarray(1), file)).toBeNull();
  expect(decryptFile(encrypted, { ...file, key: "00".repeat(32) })).toBeNull();
  expect(decryptFile(encrypted, { ...file, originalHash: "00".repeat(32) })).toBeNull();
});

test("tags round trip", () => {
  expect(readFile(photo.urls[0], fileTags(photo))).toEqual(photo);
  expect(readImeta(fileToImeta(photo))).toEqual(photo);
  expect(fileToImeta(photo)).toContain(`m ${photo.mimeType}`);
  expect(() => readImeta(["imeta", "url https://x.example"])).toThrow();
  expect(() => readFile("file:///etc/passwd", fileTags(photo))).toThrow();
});

test("geohash cells are coarse", () => {
  expect(geohashCell(57.64911, 10.40744)).toBe("u4pru");
  const { latitude, longitude } = geohashCenter(geohashCell(49.1951, 16.6068));
  expect(Math.abs(latitude - 49.1951)).toBeLessThan(0.023);
  expect(Math.abs(longitude - 16.6068)).toBeLessThan(0.023);
  expect([isGeohashCell("u4pru"), isGeohashCell("u4pruy"), isGeohashCell("u4pra")]).toEqual([true, false, false]);
});
