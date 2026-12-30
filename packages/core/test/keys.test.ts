import { expect, test } from "bun:test";
import {
  keyPair,
  proveRequest,
  type Reader,
  bodyKey,
  bytesToHex,
  circleGrant,
  epochKeys,
  circleFromSecret,
  contactSecret,
  discoveryHash,
  discoveryKey,
  evoluOwnerBytes,
  hexToBytes,
  newRoot,
  nobleSecp,
  nostrKeyFromRoot,
  offerKey,
  phraseToRoot,
  requestKey,
  rootToPhrase,
} from "../src/index";
import { macOf } from "../src/circle";
import { deriveKey, mailboxKey } from "../src/keys";
import { required } from "./fixtures";
import vectors from "./vectors/keys.json";

const root = hexToBytes(vectors.root);
const answer = (domain: string, output: Uint8Array | null) => ({ domain, output });

// The vectors come from a separate Python implementation.
test("derived keys match the vectors", () => {
  for (const { label, secretKey, publicKey } of vectors.keys) {
    const key = deriveKey(nobleSecp, root, label);
    expect({ label, secretKey: bytesToHex(key.sk), publicKey: key.pk }).toEqual({ label, secretKey, publicKey });
  }
  expect(bytesToHex(evoluOwnerBytes(root))).toBe(vectors.evolu);
});

test("each key uses its own label", () => {
  const epoch = "00112233445566778899aabbccddeeff";
  const offer = "ffeeddccbbaa99887766554433221100";
  const keys = [
    discoveryKey(nobleSecp, root, "tel:+420777123456"),
    discoveryKey(nobleSecp, root, `nostr:${"ab".repeat(32)}`),
    discoveryKey(nobleSecp, root, "qr"),
    mailboxKey(nobleSecp, root, epoch),
    offerKey(nobleSecp, root, offer),
    bodyKey(nobleSecp, root, offer, "0123456789abcdef0123456789abcdef"),
    requestKey(nobleSecp, root, offerKey(nobleSecp, root, offer).pk),
  ];
  expect(keys.map(({ pk }) => pk)).toEqual(vectors.keys.map(({ publicKey }) => publicKey));
});

test("circles, MACs and discovery hashes match the vectors", () => {
  const { contactCircle, friendCircle, keys } = vectors;
  const [one = "", two = ""] = contactCircle.outputs;
  const secret = contactSecret([answer("two.example", hexToBytes(two)), answer("one.example", hexToBytes(one))]);
  expect(secret && bytesToHex(secret)).toBe(contactCircle.secret);
  const circle = circleFromSecret(nobleSecp, hexToBytes(contactCircle.secret));
  expect([circle.key.pk, bytesToHex(circle.macKey)]).toEqual([contactCircle.publicKey, contactCircle.macKey]);
  const [offer, body, request] = [required(keys[4]), required(keys[5]), required(keys[6])].map(
    ({ secretKey }) => keyPair(nobleSecp, hexToBytes(secretKey)),
  );
  const [offerPk, bodyPk, requestPk] = [required(offer).pk, required(body).pk, required(request).pk];
  expect(macOf(circle.macKey, [offerPk, bodyPk, circle.key.pk], "contact")).toBe(contactCircle.pointerMac);
  const reader: Reader = { type: "contact", circle, relays: [], route: { via: "own number" } };
  const bodies = [{ key: required(body), relays: [], expiresAt: 0 }];
  expect(proveRequest({ offerPubkey: offerPk, bodies, readers: [reader] }, requestPk)).toEqual({
    mac: vectors.readerMac,
    circle: { pubkey: circle.key.pk, mac: contactCircle.requestMac },
  });
  const { grant, ...friends } = friendCircle;
  const { proof, ...pair } = grant;
  const epoch = { id: "00112233445566778899aabbccddeeff", time: 1, relays: [] };
  const mine = epochKeys(nobleSecp, root, epoch.id);
  expect({
    seed: bytesToHex(mine.seed),
    mailbox: mine.mailbox.pk,
    publicKey: mine.circle.key.pk,
    macKey: bytesToHex(mine.circle.macKey),
  }).toEqual(friends);
  expect(circleGrant(nobleSecp, epoch, mine, pair).proof).toBe(proof);
  const { domain, output, hash } = vectors.discoveryHash;
  expect(discoveryHash(domain, hexToBytes(output))).toBe(hash);
});

test("a contact circle needs every directory", () => {
  const output = new Uint8Array(64);
  expect(contactSecret([answer("a", output), answer("b", null)])).toBeNull();
  expect(contactSecret([answer("a", output), answer("b", new Uint8Array(32))])).toBeNull();
  expect(contactSecret([])).toBeNull();
  expect(contactSecret([answer("a", output), answer("b", output)])).not.toEqual(contactSecret([answer("a", output)]));
});

test("recovery phrase", () => {
  const fresh = newRoot();
  expect(phraseToRoot(rootToPhrase(fresh))).toEqual(fresh);
  expect(phraseToRoot(`  ${rootToPhrase(root).toUpperCase().replaceAll(" ", "\n ")} `)).toEqual(root);
  expect(phraseToRoot("abandon ".repeat(12))).toBeNull();
  expect(phraseToRoot(`${"abandon ".repeat(23)}art`)).toBeNull();
});

test("nostr identity follows NIP-06", async () => {
  const phrase = "leader monkey parrot ring guide accident before fence cannon height naive bean";
  const phraseRoot = phraseToRoot(phrase);
  if (!phraseRoot) throw new Error("phrase");
  const { sk, pk } = await nostrKeyFromRoot(nobleSecp, phraseRoot);
  expect(bytesToHex(sk)).toBe("7f7ff03d123792d6ac594bfa67bf6d0c0ab55b6b1fdb6249303fe861f1ccba9a");
  expect(pk).toBe("17162c921dc4d2518f9a101db33695df1afb56ab82f5ff3e5da6eec3ca5cd917");
});
