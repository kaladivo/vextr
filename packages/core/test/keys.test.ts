import { expect, test } from "bun:test";
import { bech32, bech32m } from "@scure/base";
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
  offerKey,
  recoveryKeyToRoot,
  requestKey,
  rootToRecoveryKey,
} from "../src/index";
import { macOf } from "../src/circle";
import { deriveKey, mailboxKey, reportKey } from "../src/keys";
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
    reportKey(nobleSecp, root, "2027-01"),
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
  expect(proveRequest({ offerPubkey: offerPk, bodies, readers: [reader] }, requestPk, [])).toEqual({
    mac: vectors.readerMac,
    circles: [{ pubkey: circle.key.pk, mac: contactCircle.requestMac }],
    friends: [],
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

test("a recovery key is one word and brings the root back", () => {
  expect(rootToRecoveryKey(root)).toBe(vectors.recoveryKey);
  const fresh = newRoot();
  expect(rootToRecoveryKey(fresh)).toMatch(/^vextr1[a-z0-9]{32}$/);
  expect(recoveryKeyToRoot(rootToRecoveryKey(fresh))).toEqual(fresh);
});

test("a recovery key may have capitals, spaces and line breaks", () => {
  const { recoveryKey } = vectors;
  const messy = ` \r\n${recoveryKey.slice(0, 12).toUpperCase()} ${recoveryKey.slice(12, 20)}\n\t${recoveryKey.slice(20)}\u00a0\n`;
  expect(recoveryKeyToRoot(messy)).toEqual(root);
});

test("whatever is not a whole recovery key is refused", () => {
  const { recoveryKey } = vectors;
  const encode = (prefix: string, length: number) => bech32.encode(prefix, bech32.toWords(new Uint8Array(length)));
  const wrong = {
    empty: "",
    "a wrong checksum": `${recoveryKey.slice(0, -1)}q`,
    "two characters swapped": recoveryKey.replace("sy", "ys"),
    "a part": recoveryKey.slice(0, -3),
    "no prefix": recoveryKey.slice("vextr1".length),
    "an nsec": encode("nsec", 32),
    "another prefix": encode("vextx", 16),
    "too short": encode("vextr", 15),
    "too long": encode("vextr", 17),
    "as long as an nsec": encode("vextr", 32),
    "the other checksum": bech32m.encode("vextr", bech32m.toWords(root)),
    words: "abandon ".repeat(12),
  };
  const accepted = Object.entries(wrong).filter(([, text]) => recoveryKeyToRoot(text) !== null);
  expect(accepted).toEqual([]);
});
