export type ReasonClass = "auth" | "rate" | "duplicate" | "permanent" | "transient";

const PERMANENT = /^(invalid|restricted|blocked|unsupported|pow|deleted|mute)\b/;

/** Relays write `ERROR: auth-required: ...` too, so the marker counts wherever it stands. */
export function classifyReason(reason: string): ReasonClass {
  const text = reason.toLowerCase().replace(/^(error|closed):\s*/, "");
  if (text.includes("auth-required")) return "auth";
  if (/rate.?limit/.test(text)) return "rate";
  // The relay has a newer version of the same event, which is mine too.
  if (/^(duplicate|replaced)\b/.test(text)) return "duplicate";
  return PERMANENT.test(text) ? "permanent" : "transient";
}
