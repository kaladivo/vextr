import { parseEvent, type NostrEvent } from "../event";
import { check, parsed, readArray, readHex, readJson, readText } from "../parse";
import type { Filter } from "./filter";

export type RelayMessage =
  | { readonly type: "event"; readonly sub: string; readonly event: NostrEvent }
  | { readonly type: "eose"; readonly sub: string; readonly hints: readonly string[] }
  | { readonly type: "closed"; readonly sub: string; readonly reason: string; readonly waitMs?: number }
  | { readonly type: "ok"; readonly id: string; readonly accepted: boolean; readonly reason: string; readonly waitMs?: number }
  | { readonly type: "auth"; readonly challenge: string }
  | { readonly type: "notice"; readonly text: string }
  | { readonly type: "unknown" };

export type ClientMessage =
  | readonly ["EVENT" | "AUTH", NostrEvent]
  | readonly ["REQ", string, Filter]
  | readonly ["CLOSE", string];

const MAX_WAIT = 60_000;

/** Null means the relay broke the protocol. */
export function parseRelayMessage(text: string): RelayMessage | null {
  return parsed(() => {
    const [verb, first, second, third, fourth] = readList(readJson(text, "relay message"));
    switch (verb) {
      case "EVENT": {
        const event = parseEvent(second);
        check(event !== null, "event");
        return { type: "event", sub: readSub(first), event };
      }
      case "EOSE":
        return { type: "eose", sub: readSub(first), hints: readHints(second) };
      case "CLOSED":
        return { type: "closed", sub: readSub(first), reason: cleanText(second), waitMs: readWait(third) };
      case "OK":
        check(typeof second === "boolean", "ok");
        return { type: "ok", id: readHex(first, "id"), accepted: second, reason: cleanText(third), waitMs: readWait(fourth) };
      case "AUTH":
        return { type: "auth", challenge: readText(first, "challenge", 1000) };
      case "NOTICE":
        return { type: "notice", text: cleanText(first) };
      default:
        return { type: "unknown" };
    }
  });
}

function readList(value: unknown): readonly unknown[] {
  return readArray(value, "relay message", (item) => item, 10);
}

function readSub(value: unknown): string {
  return readText(value, "subscription", 64);
}

function readHints(value: unknown): string[] {
  return Array.isArray(value) ? value.slice(0, 10).filter((hint) => typeof hint === "string") : [];
}

function readWait(value: unknown): number | undefined {
  return typeof value === "string" && /^[1-9]\d{0,8}$/.test(value) ? Math.min(Number(value), MAX_WAIT) : undefined;
}

/** Control, invisible and text direction characters. Spelled out, because Hermes may lack `\p{C}`. */
// oxlint-disable-next-line no-control-regex
const UNPRINTABLE = /[\s\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]+/g;

/** Relay text ends up on a screen. */
export function cleanText(value: unknown): string {
  return typeof value === "string" ? value.slice(0, 200).replace(UNPRINTABLE, " ").trim() : "";
}
