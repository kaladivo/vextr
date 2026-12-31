import { expect, test } from "bun:test";
import { constants, generateKeyPairSync, privateDecrypt, randomBytes, verify, type KeyObject } from "node:crypto";
import { invert, mod } from "@noble/curves/abstract/modular.js";
import { bytesToNumberBE } from "@noble/curves/utils.js";
import { base64 } from "@scure/base";
import { hasPass, hexToBytes, bytesToHex, KIND, nobleSecp as secp, openWrap, parseReport, requestPass, reportWrap, type Report } from "../src/index";
import { reportKey } from "../src/keys";
import { blind, isSigned } from "../src/pass";
import { randomKeyPair } from "../src/secp";
import vector from "./vectors/rfc9474.json";
import { required } from "./fixtures";

const NOW = 1_800_000_000;
const MONTH = "2027-01";
const root = randomBytes(16);
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const modulusOf = (key: KeyObject) => Buffer.from(required(key.export({ format: "jwk" }).n), "base64url").toString("base64");
const modulus = modulusOf(publicKey);
const sign = (blinded: string, key = privateKey) =>
  privateDecrypt({ key, padding: constants.RSA_NO_PADDING }, Buffer.from(blinded, "base64")).toString("base64");

test("a blind signature has the values of RFC 9474, appendix A.4", () => {
  const [message, n] = [hexToBytes(vector.msg), hexToBytes(vector.n)];
  // The RFC names the inverse of the factor.
  const factor = invert(BigInt(`0x${vector.inv}`), BigInt(`0x${vector.n}`)).toString(16).padStart(vector.n.length, "0");
  const { blinded, unblind } = blind(message, n, hexToBytes(factor));
  expect(bytesToHex(blinded)).toBe(vector.blinded_msg);
  expect(bytesToHex(required(unblind(hexToBytes(vector.blind_sig))))).toBe(vector.sig);
  expect(isSigned(message, hexToBytes(vector.sig), n)).toBe(true);
  expect(isSigned(randomBytes(32), hexToBytes(vector.sig), n)).toBe(false);
});

test("a pass is the same on every device, OpenSSL accepts it, and the request says nothing about the number", () => {
  const request = requestPass(secp, root, "tel:+420777123456", MONTH, modulus);
  expect(requestPass(secp, root, "tel:+420777123456", MONTH, modulus).blinded).toBe(request.blinded);
  const other = requestPass(secp, root, "tel:+420777123457", MONTH, modulus);
  expect(other.blinded).not.toBe(request.blinded);
  const pass = required(request.finish(sign(request.blinded)));
  expect(other.finish(sign(other.blinded))).toEqual(pass);
  const key = hexToBytes(reportKey(secp, root, MONTH).pk);
  const options = { key: publicKey, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: 0 };
  expect(verify("sha384", key, options, base64.decode(pass.signature))).toBe(true);
  expect(request.finish(base64.encode(new Uint8Array(256).fill(7)))).toBeNull();
});

test("a verifier that shows two keys for one month cannot tell from the requests whose pass it sees later", () => {
  const keys = [{ privateKey, publicKey }, generateKeyPairSync("rsa", { modulusLength: 2048 })].map(({ privateKey: key, publicKey: shown }) => {
    const text = modulusOf(shown);
    const request = requestPass(secp, root, "tel:+420777123456", MONTH, text);
    const signed = sign(request.blinded, key);
    const [n, answer, signature] = [text, signed, required(request.finish(signed)).signature].map((value) => bytesToNumberBE(base64.decode(value)));
    return { n: required(n), factor: mod(required(answer) * invert(required(signature), required(n)), required(n)) };
  });
  const [one, two] = [required(keys[0]), required(keys[1])];
  // With the same secret for both keys, this would be that secret, and so far below the product of the keys.
  const common = one.factor + one.n * mod((two.factor - one.factor) * invert(mod(one.n, two.n), two.n), two.n);
  expect(common > 1n << 2200n).toBe(true);
});

test("a report names the offer and a reason, and only the key of the pass can use it", () => {
  const body = randomKeyPair(secp);
  const request = requestPass(secp, root, "tel:+420777123456", MONTH, modulus);
  const pass = required(request.finish(sign(request.blinded)));
  const send = (from: Uint8Array, change: Partial<Report> = {}) => {
    const wrap = reportWrap(secp, from, { offer: "ab".repeat(32), reason: "scam", at: NOW, pass, ...change }, body.pk, NOW);
    return required(openWrap(secp, wrap, body, NOW).rumor);
  };
  const report = required(parseReport(send(root), NOW));
  expect(report).toEqual({ offer: "ab".repeat(32), reason: "scam", at: NOW, pass, key: reportKey(secp, root, MONTH).pk });
  expect(hasPass(report, modulus)).toBe(true);
  expect(hasPass(report, base64.encode(randomBytes(256)))).toBe(false);
  expect(hasPass(report, "?")).toBe(false);
  expect(hasPass(required(parseReport(send(randomBytes(16)), NOW)), modulus)).toBe(false);

  expect(parseReport(send(root, { offer: "ab" }), NOW)).toBeNull();
  expect(parseReport(send(root, { reason: "rude" as "hate" }), NOW)).toBeNull();
  expect(parseReport(send(root, { at: NOW + 7200 }), NOW)).toBeNull();
  expect(parseReport(send(root, { pass: { ...pass, month: "2027-02" } }), NOW)).toBeNull();
  expect(parseReport({ ...send(root), kind: KIND.offer }, NOW)).toBeNull();
});
