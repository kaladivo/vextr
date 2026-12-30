import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { parseAttestation, type Attestation, type Attester } from "./attestation";
import { findTag, parseEvent, type NostrEvent, type Rumor, type Tag } from "./event";
import { pubkeyOf, readNostr, readTel, type NostrIdentifier, type TelIdentifier } from "./identifier";
import { MAX_NAME } from "./link";
import { fileToImeta, readImeta, type MediaFile } from "./media";
import { conversationKey, nip44Decrypt } from "./nip44";
import { check, parsed, readHex, readJson, readText } from "./parse";
import { bytesToHex, type Hex, type KeyPair, type Secp } from "./secp";
import type { Signer } from "./signer/signer";
import { optionalTag } from "./tags";

export const REVEAL_FIELDS = ["name", "photo", "phone", "npub"] as const;
export type RevealField = (typeof REVEAL_FIELDS)[number];

export type RevealValues = {
  readonly name: string | null;
  readonly photo: MediaFile | null;
  readonly phone: TelIdentifier | null;
  readonly npub: NostrIdentifier | null;
};

/** Convinces the peer and nobody else, because the peer could have made it too. */
export type RevealProof = {
  /** The npub, or the discovery key of the phone number. */
  readonly pubkey: Hex;
  readonly ciphertext: string;
};

export type Reveal = {
  readonly values: RevealValues;
  readonly proofs: readonly RevealProof[];
  /** Ties the discovery key to the hash of the phone number. Not verified yet. */
  readonly attestation: NostrEvent | null;
};

/** Who tells whom what. `ask` is the id of the question that `reveal-ok` answers. */
export type RevealContext = { readonly from: Hex; readonly to: Hex; readonly ask: Hex; readonly values: RevealValues };

/** The text both sides compute. */
export function revealStatement({ from, to, ask, values }: RevealContext): Hex {
  const { name, photo, phone, npub } = values;
  const fields = ["vextr/reveal/v1", from, to, ask, name, photo?.originalHash ?? null, phone, npub];
  return bytesToHex(sha256(utf8ToBytes(JSON.stringify(fields))));
}

/** `signer` holds the revealed npub, or the discovery key of the revealed phone number (`createLocalSigner`). */
export async function proveReveal(signer: Signer, context: RevealContext): Promise<RevealProof> {
  const ciphertext = await signer.nip44Encrypt(context.to, revealStatement(context));
  return { pubkey: signer.publicKey, ciphertext };
}

export type RevealCheck = {
  readonly npub: boolean;
  /**
   * A directory attested the sender's key for `hash`. The phone is verified when a lookup of the revealed number
   * gives the same hash. Null when there is no valid proof.
   */
  readonly phone: { readonly hash: Hex; readonly attestation: Attestation } | null;
};

/** `me` and `peer` are the keys of the chat, the third argument an item of `RevealState.received`. Values without a proof are shown as "not verified". */
export function checkReveal(
  secp: Secp,
  me: KeyPair,
  peer: Hex,
  { ask, reveal }: { readonly ask: Hex; readonly reveal: Reveal },
  trusted: readonly Attester[],
  now: number,
): RevealCheck {
  const statement = revealStatement({ from: peer, to: me.pk, ask, values: reveal.values });
  const proven = (pubkey: Hex) =>
    reveal.proofs.some(
      (proof) =>
        proof.pubkey === pubkey &&
        parsed(() => nip44Decrypt(proof.ciphertext, conversationKey(secp, me, pubkey))) === statement,
    );
  const attestation = parseAttestation(secp, reveal.attestation, trusted, now);
  const { npub, phone } = reveal.values;
  const phoneProven = phone !== null && attestation?.scheme === "tel" && proven(attestation.pubkey);
  return {
    npub: npub !== null && proven(pubkeyOf(npub)),
    phone: phoneProven ? { hash: attestation.hash, attestation } : null,
  };
}

export function revealTags({ values, proofs, attestation }: Reveal): Tag[] {
  return [
    ...(values.name === null ? [] : [["name", values.name]]),
    ...(values.photo === null ? [] : [fileToImeta(values.photo)]),
    ...(values.phone === null ? [] : [["phone", values.phone]]),
    ...(values.npub === null ? [] : [["npub", values.npub]]),
    ...proofs.map(({ pubkey, ciphertext }) => ["proof", pubkey, ciphertext]),
    ...(attestation === null ? [] : [["attestation", JSON.stringify(attestation)]]),
  ];
}

export function readReveal(rumor: Rumor): Reveal {
  const photo = findTag(rumor, "imeta");
  const proofs = rumor.tags.filter(([name]) => name === "proof");
  const values = {
    name: optionalTag(rumor, "name", (value) => readText(value, "name", MAX_NAME)),
    photo: photo ? readImeta(photo) : null,
    phone: optionalTag(rumor, "phone", readTel),
    npub: optionalTag(rumor, "npub", readNostr),
  };
  // An empty answer must not make the other app send its values.
  check(Object.values(values).some((value) => value !== null) && proofs.length <= 2, "reveal");
  return {
    values,
    proofs: proofs.map(([, pubkey, ciphertext]) => ({
      pubkey: readHex(pubkey, "proof key"),
      ciphertext: readText(ciphertext, "proof", 1000),
    })),
    attestation: optionalTag(rumor, "attestation", (json) => parseEvent(readJson(json, "attestation"))),
  };
}
