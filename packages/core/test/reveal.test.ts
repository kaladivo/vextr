import { expect, test } from "bun:test";
import { checkReveal,
  createLocalSigner, nobleSecp, parseChatMessage, proveReveal, type Reveal, type RevealValues } from "../src/index";
import { chatTemplate } from "../src/chat-message";
import { toRumor } from "../src/event";
import { revealStatement } from "../src/reveal";
import { createDirectory } from "./directory";
import { key, NOW, photo, required } from "./fixtures";

const directory = createDirectory("verify.example.com");
const [offer, request, npub, phoneKey, thief] = [key(1), key(2), key(3), key(4), key(5)];
const phone = "tel:+420777111111" as const;
const values: RevealValues = { name: "Ana", photo, phone, npub: `nostr:${npub.pk}` };
const ask = "ab".repeat(32);
const attestation = directory.attest(phoneKey.pk, phone, NOW);

const prove = (revealing: typeof npub, to = request.pk, what = values) =>
  proveReveal(createLocalSigner(nobleSecp, revealing.sk), { from: offer.pk, to, ask, values: what });
const check = (reveal: Reveal, me = request, answered = ask) =>
  checkReveal(nobleSecp, me, offer.pk, { ask: answered, reveal }, [directory.attester], NOW);

test("proves the npub and the phone to the peer", async () => {
  const reveal: Reveal = { values, proofs: [await prove(npub), await prove(phoneKey)], attestation: attestation.event };
  const template = chatTemplate({ type: "reveal-ok", re: ask, reveal }, request.pk, NOW);
  const message = required(parseChatMessage(toRumor(template, offer.pk), { offer: offer.pk, request: request.pk }));
  if (message.type !== "reveal-ok") throw new Error("type");
  const result = check(message.reveal);
  expect(result.npub).toBe(true);
  expect(result.phone?.hash).toBe(directory.hashOf(phone));
});

test("without a proof nothing is verified", async () => {
  const none: Reveal = { values, proofs: [], attestation: attestation.event };
  expect(check(none)).toEqual({ npub: false, phone: null });
  const asThief: Reveal = { values, proofs: [await prove(thief)], attestation: attestation.event };
  expect(check(asThief)).toEqual({ npub: false, phone: null });
  const mislabeled: Reveal = { ...none, proofs: [{ ...(await prove(thief)), pubkey: npub.pk }] };
  expect(check(mislabeled).npub).toBe(false);
  const untrusted: Reveal = { values, proofs: [await prove(phoneKey)], attestation: null };
  expect(check(untrusted).phone).toBeNull();
});

test("a proof is bound to the values, the question and both chat keys", async () => {
  const proofs = [await prove(npub)];
  expect(check({ values, proofs, attestation: null }).npub).toBe(true);
  expect(check({ values: { ...values, name: "Eva" }, proofs, attestation: null }).npub).toBe(false);
  // The peer passes the reveal on in another chat.
  expect(check({ values, proofs, attestation: null }, thief).npub).toBe(false);
  // The proof answered another question.
  expect(check({ values, proofs, attestation: null }, request, "cd".repeat(32)).npub).toBe(false);
  const context = { from: offer.pk, to: request.pk, ask, values };
  expect(revealStatement(context)).not.toBe(revealStatement({ ...context, from: request.pk, to: offer.pk }));
});

test("the peer could have made the proof, so it convinces nobody else", async () => {
  const statement = revealStatement({ from: offer.pk, to: request.pk, ask, values });
  const fake = {
    pubkey: npub.pk,
    ciphertext: await createLocalSigner(nobleSecp, request.sk).nip44Encrypt(npub.pk, statement),
  };
  expect(check({ values, proofs: [fake], attestation: null }).npub).toBe(true);
});
