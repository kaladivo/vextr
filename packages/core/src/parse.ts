/**
 * A value breaks the protocol. Parsers of foreign data turn it into null through `parsed`. It reaches the app only when
 * the app itself builds a message that every receiver would drop.
 */
export class Invalid extends Error {
  override name = "Invalid";
}

export type Fields = { readonly [key: string]: unknown };

/** Runs a reader that throws `Invalid` and returns null instead. Other errors are bugs and pass through. */
export function parsed<T>(read: () => T): T | null {
  try {
    return read();
  } catch (error) {
    if (error instanceof Invalid) return null;
    throw error;
  }
}

export function check(condition: boolean, what: string): asserts condition {
  if (!condition) throw new Invalid(what);
}

function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readFields(value: unknown, what: string): Fields {
  check(isFields(value), what);
  return value;
}

export function readJson(text: string, what: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new Invalid(what);
  }
}

export function readText(value: unknown, what: string, maxLength = Number.POSITIVE_INFINITY): string {
  check(typeof value === "string" && value.length <= maxLength, what);
  return value;
}

export function readInt(value: unknown, what: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  check(typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max, what);
  return value;
}

/** A whole number written as text, the way nostr tags carry it. */
export function readIntText(value: unknown, what: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  check(typeof value === "string" && /^(0|[1-9]\d{0,15})$/.test(value), what);
  return readInt(Number(value), what, min, max);
}

export function readHex(value: unknown, what: string, bytes = 32): string {
  check(typeof value === "string" && value.length === bytes * 2 && /^[0-9a-f]+$/.test(value), what);
  return value;
}

export function readArray<T>(value: unknown, what: string, read: (item: unknown) => T, maxItems = Number.POSITIVE_INFINITY): T[] {
  check(Array.isArray(value) && value.length <= maxItems, what);
  return value.map(read);
}

export function readOneOf<const T extends string>(value: unknown, what: string, options: readonly T[]): T {
  const option = options.find((candidate) => candidate === value);
  check(option !== undefined, what);
  return option;
}
