import { expect, test } from "bun:test";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { bytesToHex, hexToBytes, keyPair, nobleSecp, type Secp } from "../src/index";
import { conversationKey, freshConversationKey, nip44Decrypt, nip44Encrypt, paddedLength } from "../src/nip44";
import vectors from "./vectors/nip44.json";

const { valid, invalid } = vectors.v2;
const hash = (text: string) => bytesToHex(sha256(utf8ToBytes(text)));

test("official conversation keys", () => {
  for (const { sec1, pub2, conversation_key } of valid.get_conversation_key) {
    expect(bytesToHex(freshConversationKey(nobleSecp, hexToBytes(sec1), pub2))).toBe(conversation_key);
  }
  for (const { sec1, pub2 } of invalid.get_conversation_key) {
    expect(() => freshConversationKey(nobleSecp, hexToBytes(sec1), pub2)).toThrow();
  }
});

test("official padding", () => {
  for (const [length = 0, padded = 0] of valid.calc_padded_len) expect(paddedLength(length)).toBe(padded);
});

test("official messages", () => {
  for (const { conversation_key, nonce, plaintext, payload } of valid.encrypt_decrypt) {
    const key = hexToBytes(conversation_key);
    expect(nip44Encrypt(plaintext, key, hexToBytes(nonce))).toBe(payload);
    expect(nip44Decrypt(payload, key)).toBe(plaintext);
  }
  for (const vector of valid.encrypt_decrypt_long_msg) {
    const plaintext = vector.pattern.repeat(vector.repeat);
    const payload = nip44Encrypt(plaintext, hexToBytes(vector.conversation_key), hexToBytes(vector.nonce));
    expect(hash(payload)).toBe(vector.payload_sha256);
    expect(nip44Decrypt(payload, hexToBytes(vector.conversation_key))).toBe(plaintext);
  }
  for (const { payload, conversation_key } of invalid.decrypt) {
    expect(() => nip44Decrypt(payload, hexToBytes(conversation_key))).toThrow();
  }
});

test("lengths around the extended prefix, from the text of NIP-44", () => {
  const key = hexToBytes("c41c775356fd92eadc63ff5a0dc1da211b268cbea22316767095b2871ea1412d");
  const nonce = hexToBytes("1".padStart(64, "0"));
  const expected: [number, string][] = [
    [65535, "6d8c2810d1e870fbaa1f0a0937126cca837a15f9260e27060c331d70a3c0bc84"],
    [65536, "b7b4edb36ba92e267d322d56d9aebc22e7fa96ff52e3c12adc07f07a43cbc616"],
    [65537, "eeb7c7c5373894ea2c1547cfd3ccb15d5a0b2d619da852e5c79df792dcc9e435"],
  ];
  for (const [length, payloadHash] of expected) {
    const payload = nip44Encrypt("a".repeat(length), key, nonce);
    expect(hash(payload)).toBe(payloadHash);
    expect(nip44Decrypt(payload, key).length).toBe(length);
  }
  expect(() => nip44Encrypt("", key)).toThrow();
});

test("conversation keys are computed once per pair", () => {
  let calls = 0;
  const counting: Secp = { ...nobleSecp, sharedX: (sk, pk) => (calls++, nobleSecp.sharedX(sk, pk)) };
  const a = keyPair(counting, new Uint8Array(32).fill(1));
  const b = keyPair(counting, new Uint8Array(32).fill(2));
  expect(conversationKey(counting, a, b.pk)).toEqual(conversationKey(counting, a, b.pk));
  expect(calls).toBe(1);
  expect(conversationKey(counting, b, a.pk)).toEqual(conversationKey(counting, a, b.pk));
  expect(calls).toBe(2);
});
