import { ristretto255_oprf } from "@noble/curves/ed25519.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import {
  DAY,
  discoveryHash,
  keyPair,
  KIND,
  nobleSecp,
  parseAttestation,
  type Attestation,
  type Attester,
  type Hex,
  type Identifier,
} from "../src/index";
import { signEvent } from "../src/event";

/** A real OPRF without the network. The production directory also proves its answers. */
export function createDirectory(domain: string) {
  const signer = keyPair(nobleSecp, sha256(utf8ToBytes(domain)));
  const evaluator = (purpose: string) => {
    const { secretKey } = ristretto255_oprf.oprf.deriveKeyPair(sha256(utf8ToBytes(domain)), utf8ToBytes(purpose));
    return (identifier: Identifier) => {
      const input = utf8ToBytes(identifier);
      const { blind, blinded } = ristretto255_oprf.oprf.blind(input);
      return ristretto255_oprf.oprf.finalize(input, blind, ristretto255_oprf.oprf.blindEvaluate(secretKey, blinded));
    };
  };
  const discovery = evaluator("tel/discovery/1");
  const attester: Attester = { domain, pubkey: signer.pk };
  const hashOf = (identifier: Identifier) => discoveryHash(domain, discovery(identifier));

  function attest(pubkey: Hex, identifier: Identifier, verifiedAt: number, issuedAt = verifiedAt): Attestation {
    const tags = [
      ["p", pubkey],
      ["hash", hashOf(identifier)],
      ["scheme", identifier.startsWith("tel:") ? "tel" : "nostr"],
      ["domain", domain],
      ["verified_at", String(verifiedAt)],
      ["expiration", String(issuedAt + 365 * DAY)],
    ];
    const event = signEvent(nobleSecp, { kind: KIND.attestation, created_at: issuedAt, tags, content: "" }, signer);
    const attestation = parseAttestation(nobleSecp, event, [attester], issuedAt);
    if (!attestation) throw new Error("directory made a bad attestation");
    return attestation;
  }

  return { attester, signer, hashOf, circleOutput: evaluator("tel/circle/1"), attest };
}
