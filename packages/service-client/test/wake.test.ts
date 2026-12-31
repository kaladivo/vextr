import { expect, test } from "bun:test";
import { createDecipheriv, createECDH, hkdfSync } from "node:crypto";
import { randomBytes } from "@noble/hashes/utils.js";
import { sealLetter } from "../src/index";

const bytes = (text: string) => new Uint8Array(Buffer.from(text, "base64url"));
const base64url = (data: Uint8Array) => Buffer.from(data).toString("base64url");

test("the example of RFC 8291", () => {
  const sealed = sealLetter(
    "When I grow up, I want to be a watermelon",
    {
      p256dh:
        "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
      auth: "BTBZMqHH6r4Tts7J_aSIgg",
    },
    bytes("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"),
    bytes("DGv6ra1nlYgDCS1FRnbzlw"),
  );
  expect(base64url(sealed)).toBe(
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
  );
});

test("only the receiver can open a letter, and each one looks different", () => {
  const receiver = createECDH("prime256v1");
  receiver.generateKeys();
  const auth = randomBytes(16);
  const keys = { p256dh: base64url(receiver.getPublicKey()), auth: base64url(auth) };
  const text = "Něco nového ve Vextru";
  const letter = sealLetter(text, keys);

  const [salt, sender, sealed] = [letter.slice(0, 16), letter.slice(21, 86), letter.slice(86, -16)];
  const derive = (key: ArrayBuffer | Uint8Array, by: Uint8Array, info: string | Uint8Array, length: number) =>
    new Uint8Array(hkdfSync("sha256", new Uint8Array(key), by, info, length));
  const info = Buffer.concat([Buffer.from("WebPush: info\0"), receiver.getPublicKey(), sender]);
  const input = derive(receiver.computeSecret(sender), auth, info, 32);
  const key = derive(input, salt, "Content-Encoding: aes128gcm\0", 16);
  const nonce = derive(input, salt, "Content-Encoding: nonce\0", 12);
  const opened = createDecipheriv("aes-128-gcm", key, nonce).setAuthTag(letter.slice(-16));
  expect(Buffer.concat([opened.update(sealed), opened.final()]).toString()).toBe(`${text}\u0002`);

  expect(sealLetter(text, keys)).not.toEqual(letter);
  expect(sealLetter("wake", keys)).toHaveLength(107);
});
