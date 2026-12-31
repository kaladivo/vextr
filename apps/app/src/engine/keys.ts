import { discoveryKey, epochKeys, offerKey, photoKey, requestKey, type EpochKeys, type Hex, type KeyPair, type OwnKey } from "@vextr/core";
import { secp } from "@vextr/native-crypto";

/** The keys that come from the root, each made once. Making one costs a millisecond. */
export function createKeys(root: () => Uint8Array) {
  const made = new Map<string, unknown>();
  const once = <T>(name: string, make: () => T): T => {
    if (!made.has(name)) made.set(name, make());
    return made.get(name) as T;
  };
  return {
    discovery: (own: OwnKey): KeyPair => once(`discovery ${own}`, () => discoveryKey(secp, root(), own)),
    offer: (id: Hex): KeyPair => once(`offer ${id}`, () => offerKey(secp, root(), id)),
    request: (offerPubkey: Hex): KeyPair => once(`request ${offerPubkey}`, () => requestKey(secp, root(), offerPubkey)),
    epoch: (id: Hex): EpochKeys => once(`epoch ${id}`, () => epochKeys(secp, root(), id)),
    /** Made again each time, because it is needed twice at most. */
    photo: (encryptedHash: Hex): KeyPair => photoKey(secp, root(), encryptedHash),
    forget: () => made.clear(),
  };
}
export type Keys = ReturnType<typeof createKeys>;
