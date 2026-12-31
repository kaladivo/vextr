import { p256 } from "@noble/curves/nist.js";
import { HOUR } from "@vextr/server-kit";

const base64url = (data: string | Uint8Array): string => Buffer.from(data).toString("base64url");

export interface Claims {
  /** Origin of the push server. */
  aud: string;
  /** At most 24 hours ahead. */
  exp: number;
  sub: string;
}

/** Tells push servers who sends (RFC 8292). Those of Apple and Google take nothing without it. */
export class Vapid {
  readonly publicKey: string;

  constructor(private readonly secretKey: Uint8Array) {
    this.publicKey = base64url(p256.getPublicKey(secretKey, false));
  }

  /** The `Authorization` of a push. It is the same for an hour, as Apple wants tokens to be used again. */
  authorization(url: string, now: number): string {
    const exp = now - (now % HOUR) + 12 * HOUR;
    return this.sign({ aud: new URL(url).origin, exp, sub: "https://vextr.app" });
  }

  sign(claims: Claims): string {
    const header = { typ: "JWT", alg: "ES256" };
    const content = [header, claims].map((part) => base64url(JSON.stringify(part))).join(".");
    const signature = p256.sign(Buffer.from(content), this.secretKey);
    return `vapid t=${content}.${base64url(signature)}, k=${this.publicKey}`;
  }
}
