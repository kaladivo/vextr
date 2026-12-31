import { afterEach, expect, test } from "bun:test";
import { connectExtension, createLocalSigner, hasExtension, nobleSecp, type EventTemplate } from "../../src/index";
import { signEvent, verifyEvent } from "../../src/event";
import { newKey } from "../net/helpers";

const template = { kind: 1, created_at: 1, tags: [["t", "x"]], content: "hi" };

afterEach(() => void Reflect.deleteProperty(globalThis, "nostr"));

test("local signer signs, encrypts and forgets its key", async () => {
  const [own, peer] = [newKey(), newKey()];
  const [signer, other] = [createLocalSigner(nobleSecp, own.sk), createLocalSigner(nobleSecp, peer.sk)];
  expect(verifyEvent(nobleSecp, await signer.signEvent(template))).toBe(true);
  expect(await other.nip44Decrypt(own.pk, await signer.nip44Encrypt(peer.pk, "x"))).toBe("x");
  signer.close();
  expect(signer.signEvent(template)).rejects.toMatchObject({ code: "closed" });
  expect(own.sk.some((byte) => byte !== 0)).toBe(true);
});

/** Uses `this`, as real extensions do. */
class FakeExtension {
  key = newKey();
  nip44?: { encrypt(peer: string, text: string): Promise<string>; decrypt(peer: string, text: string): Promise<string> } = {
    encrypt: async (peer, text) => `${peer}:${text}`,
    decrypt: async (_, text) => text.split(":")[1] ?? "",
  };
  async getPublicKey() {
    return this.key.pk;
  }
  async signEvent(event: EventTemplate) {
    if (event.content === "refuse") throw new Error("no");
    return signEvent(nobleSecp, event, this.key);
  }
}

test("browser extension", async () => {
  expect(hasExtension()).toBe(false);
  expect(connectExtension(nobleSecp)).rejects.toMatchObject({ code: "unreachable" });
  const extension = new FakeExtension();
  Reflect.set(globalThis, "nostr", extension);
  const signer = await connectExtension(nobleSecp);
  expect(signer.publicKey).toBe(extension.key.pk);
  expect((await signer.signEvent(template)).pubkey).toBe(extension.key.pk);
  expect(await signer.nip44Decrypt("p", await signer.nip44Encrypt("p", "text"))).toBe("text");
  await expect(signer.signEvent({ ...template, content: "refuse" })).rejects.toMatchObject({ code: "refused" });
  extension.key = newKey();
  await expect(signer.signEvent(template)).rejects.toMatchObject({ code: "invalid" });
  signer.close();
  await expect(signer.signEvent(template)).rejects.toMatchObject({ code: "closed" });
  extension.nip44 = undefined;
  await expect(connectExtension(nobleSecp)).rejects.toMatchObject({ code: "unsupported" });
});

test("an extension that never answers does not hold up decryption", async () => {
  const extension = new FakeExtension();
  extension.nip44 = { encrypt: async (_, text) => text, decrypt: () => new Promise(() => {}) };
  Reflect.set(globalThis, "nostr", extension);
  const signer = await connectExtension(nobleSecp, 20);
  await expect(signer.nip44Decrypt("p", "text")).rejects.toMatchObject({ code: "timeout" });
});
