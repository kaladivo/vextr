/**
 * The answer of an action that can fail. Actions never throw or reject. A failure always has a `reason` for the copy
 * file, sometimes with data to put into the text.
 */
export type Outcome<Failure extends Reason<string>, Value = undefined> =
  { readonly ok: true; readonly value: Value } | ({ readonly ok: false } & Failure);

export type Reason<Name extends string> = { readonly reason: Name };

export const done = { ok: true, value: undefined } as const;

export function succeed<Value>(value: Value): { readonly ok: true; readonly value: Value } {
  return { ok: true, value };
}

export function fail<const Name extends string>(reason: Name): { readonly ok: false; readonly reason: Name } {
  return { ok: false, reason };
}
