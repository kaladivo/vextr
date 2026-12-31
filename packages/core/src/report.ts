import { base64 } from "@scure/base";
import { findTag, type NostrEvent, type Rumor } from "./event";
import { deriveBytes, reportKey } from "./keys";
import type { Identifier } from "./identifier";
import { KIND } from "./kinds";
import { check, parsed, readHex, readOneOf, readText } from "./parse";
import { blind, isSigned } from "./pass";
import { hexToBytes, type Hex, type Secp } from "./secp";
import { expirationTag } from "./tags";
import { HOUR, monthOf, POINTER_LIFETIME, type Month } from "./time";
import { wrapRumor } from "./wrap";

export const REPORT_REASONS = ["scam", "goods", "sexual", "hate", "child", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
/** So many people have to report an offer in one month before others stop seeing it. */
export const REPORTS_TO_HIDE = 3;

/** The signature of the verifier for my report key of one month, base64. */
export type Pass = { readonly month: Month; readonly signature: string };

/** 128 bits more than the modulus, so that the remainder has no bias. */
const BLINDING_BYTES = 272;

/**
 * The verifier signs `blinded` once for each number and month, and cannot recognize the pass that `finish` makes of the
 * answer. All my devices send the same request for a number. Another number or another key of the verifier gets one that
 * has nothing in common with it.
 */
export function requestPass(secp: Secp, root: Uint8Array, identifier: Identifier, month: Month, modulus: string) {
  const key = hexToBytes(reportKey(secp, root, month).pk);
  const { blinded, unblind } = blind(key, base64.decode(modulus), deriveBytes(root, `pass/${month}/${identifier}/${modulus}`, BLINDING_BYTES));
  return {
    blinded: base64.encode(blinded),
    finish(signed: string): Pass | null {
      const signature = unblind(base64.decode(signed));
      return signature && { month, signature: base64.encode(signature) };
    },
  };
}

export type Report = {
  readonly offer: Hex;
  readonly reason: ReportReason;
  /** Of the person who reports, for one month. */
  readonly key: Hex;
  readonly at: number;
  readonly pass: Pass;
};

/** For the readers of the offer, who all have the key `to` of its body. */
export function reportWrap(
  secp: Secp,
  root: Uint8Array,
  { offer, reason, at, pass: { month, signature } }: Omit<Report, "key">,
  to: Hex,
  now: number,
): NostrEvent {
  const tags = [["p", offer, reason], ["pass", month, signature], expirationTag(at + POINTER_LIFETIME)];
  return wrapRumor(secp, { kind: KIND.report, created_at: at, tags, content: "" }, { author: reportKey(secp, root, month), to, now }).wrap;
}

/** What somebody claims. `hasPass` says whether it counts. */
export function parseReport(rumor: Rumor, now: number): Report | null {
  if (rumor.kind !== KIND.report) return null;
  return parsed(() => {
    const [, offer, reason] = findTag(rumor, "p") ?? [];
    const [, month, signature] = findTag(rumor, "pass") ?? [];
    // An hour of slack for clocks.
    check(rumor.created_at <= now + HOUR, "time");
    check(month !== undefined && /^\d{4}-\d{2}$/.test(month) && month <= monthOf(now + HOUR), "month");
    return {
      offer: readHex(offer, "offer"),
      reason: readOneOf(reason, "reason", REPORT_REASONS),
      key: rumor.pubkey,
      at: rumor.created_at,
      pass: { month, signature: readText(signature, "signature", 1000) },
    };
  });
}

/** `modulus` is the public key of the verifier for the month of the report. */
export function hasPass({ key, pass }: Report, modulus: string): boolean {
  try {
    return isSigned(hexToBytes(key), base64.decode(pass.signature), base64.decode(modulus));
  } catch {
    return false;
  }
}
