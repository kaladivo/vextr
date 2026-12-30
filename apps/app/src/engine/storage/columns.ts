export type RawValue = string | number | null;
export type RawRow = Readonly<Record<string, RawValue>> & { readonly id: string };

type Kind = "text" | "number" | "flag" | "json";
/** `value` exists only for the type. */
export type Column<T, Optional extends boolean = boolean> = {
  readonly kind: Kind;
  readonly optional: Optional;
  readonly value?: T;
};
export type Columns = Readonly<Record<string, Column<unknown>>>;

export const text = <T extends string = string>(): Column<T, false> => ({ kind: "text", optional: false });
export const number = (): Column<number, false> => ({ kind: "number", optional: false });
export const flag = (): Column<boolean, false> => ({ kind: "flag", optional: false });
/** Replaced as a whole when two devices change it. Secret bytes go in as hex. */
export const json = <T>(): Column<T, false> => ({ kind: "json", optional: false });
export const maybe = <T>(column: Column<T, false>): Column<T, true> => ({ ...column, optional: true });

type ValueOf<C> = C extends Column<infer T, infer Optional> ? (Optional extends true ? T | null : T) : never;
type RequiredKey<C extends Columns> = { [K in keyof C]: C[K] extends Column<unknown, true> ? never : K }[keyof C];

export type Row<C extends Columns> = { readonly id: string } & { readonly [K in keyof C]: ValueOf<C[K]> };
/** What a new row needs. Everything that is left out becomes null. */
export type NewRow<C extends Columns> = { readonly [K in RequiredKey<C>]: ValueOf<C[K]> } & {
  readonly [K in keyof C]?: ValueOf<C[K]>;
};

export function encode(columns: Columns, values: Readonly<Record<string, unknown>>): Record<string, RawValue> {
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [name, toRaw(columns[name], value)]));
}

function toRaw(column: Column<unknown> | undefined, value: unknown): RawValue {
  if (!column) throw new Error("Unknown column");
  if (value === null || value === undefined) return null;
  if (column.kind === "json") return JSON.stringify(value);
  return column.kind === "flag" ? Number(value) : (value as RawValue);
}

/** Null while a part of the row is missing: changes of another device arrive in any order. */
export function decode<C extends Columns>(columns: C, raw: RawRow): Row<C> | null {
  const row: Record<string, unknown> = { id: raw.id };
  for (const [name, { kind, optional }] of Object.entries(columns)) {
    const value = raw[name] ?? null;
    if (value === null && !optional) return null;
    if (value === null) row[name] = null;
    else if (kind === "json") row[name] = JSON.parse(String(value));
    else row[name] = kind === "flag" ? value === 1 : value;
  }
  return row as Row<C>;
}
