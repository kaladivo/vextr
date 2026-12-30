import { requireNativeModule } from "expo";
import type { NativeCrypto, Secp } from "./types";
import { withInputChecks } from "./withInputChecks";

type VextrNativeCrypto = Omit<NativeCrypto, "secp"> & {
  secpPublicKey: Secp["publicKey"];
  schnorrSign: Secp["sign"];
  schnorrVerify: Secp["verify"];
  sharedX: Secp["sharedX"];
};

const native = requireNativeModule<VextrNativeCrypto>("VextrNativeCrypto");

export const { secp, aesGcmEncrypt, aesGcmDecrypt, sha256 } = withInputChecks({
  secp: {
    publicKey: native.secpPublicKey,
    sign: native.schnorrSign,
    verify: native.schnorrVerify,
    sharedX: native.sharedX,
  },
  aesGcmEncrypt: native.aesGcmEncrypt,
  aesGcmDecrypt: native.aesGcmDecrypt,
  sha256: native.sha256,
});
