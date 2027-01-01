import { concatBytes } from "@noble/hashes/utils.js";
import { requireNativeModule } from "expo";
import type { NativeCrypto, Secp } from "./types";
import { withInputChecks } from "./withInputChecks";

/** A batch is one array, because Expo copies each array on its own. */
type VextrNativeCrypto = Omit<NativeCrypto, "secp" | "ristretto"> & {
  secpPublicKey: Secp["publicKey"];
  schnorrSign: Secp["sign"];
  schnorrVerify: Secp["verify"];
  sharedX: Secp["sharedX"];
  /** Returns blind, blinded, blind, blinded and so on. */
  ristrettoBlind(hashes: Uint8Array): Promise<Uint8Array>;
  ristrettoUnblind(
    elements: Uint8Array,
    blinds: Uint8Array,
  ): Promise<Uint8Array>;
  ristrettoWeightedSum(
    elements: Uint8Array,
    weights: Uint8Array,
  ): Promise<Uint8Array>;
};

const native = requireNativeModule<VextrNativeCrypto>("VextrNativeCrypto");

const split = (batch: Uint8Array, length: number): Uint8Array[] =>
  Array.from({ length: batch.length / length }, (_, index) =>
    batch.slice(index * length, (index + 1) * length),
  );

export const { secp, ristretto, aesGcmEncrypt, aesGcmDecrypt, sha256 } =
  withInputChecks({
    secp: {
      publicKey: native.secpPublicKey,
      sign: native.schnorrSign,
      verify: native.schnorrVerify,
      sharedX: native.sharedX,
    },
    ristretto: {
      async blind(hashes) {
        const blindings = await native.ristrettoBlind(concatBytes(...hashes));
        return split(blindings, 64).map((blinding) => ({
          blind: blinding.slice(0, 32),
          blinded: blinding.slice(32),
        }));
      },
      async unblind(elements, blinds) {
        const unblinded = await native.ristrettoUnblind(
          concatBytes(...elements),
          concatBytes(...blinds),
        );
        return split(unblinded, 32);
      },
      weightedSum: (elements, weights) =>
        native.ristrettoWeightedSum(
          concatBytes(...elements),
          concatBytes(...weights),
        ),
    },
    aesGcmEncrypt: native.aesGcmEncrypt,
    aesGcmDecrypt: native.aesGcmDecrypt,
    sha256: native.sha256,
  });
