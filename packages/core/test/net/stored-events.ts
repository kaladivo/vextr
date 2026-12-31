import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Filter, NostrEvent } from "../../src/index";
import { tagValue } from "../../src/event";

export const isExpired = (event: NostrEvent) => Number(tagValue(event, "expiration") ?? Infinity) <= Date.now() / 1000;
const addressOf = ({ kind, pubkey, tags }: NostrEvent) =>
  kind >= 30_000 && kind < 40_000 ? `address ${kind}:${pubkey}:${tags.find(([name]) => name === "d")?.[1]}` : null;

/** An event is under all of its places, and whatever matches a filter is under one of the places of the filter. */
const placesOf = ({ kind, tags }: NostrEvent): readonly string[] =>
  ["all", `kind ${kind}`, ...tags.flatMap(([name = "", value]) => (name.length === 1 ? [`#${name} ${value}`] : []))];

function placesIn(filter: Filter): readonly string[] {
  const [name, values] = Object.entries(filter).find(([key]) => key.startsWith("#")) ?? [];
  if (Array.isArray(values)) return values.map((value) => `${name} ${value}`);
  return filter.kinds?.map((kind) => `kind ${kind}`) ?? ["all"];
}

class Places<T> {
  private readonly items = new Map<string, Set<T>>();

  add(places: readonly string[], item: T) {
    for (const place of places) {
      const known = this.items.get(place);
      if (known) known.add(item);
      else this.items.set(place, new Set([item]));
    }
  }

  delete(places: readonly string[], item: T) {
    for (const place of places) {
      const known = this.items.get(place);
      known?.delete(item);
      if (known?.size === 0) this.items.delete(place);
    }
  }

  at(places: readonly string[]): Set<T> {
    return new Set(places.flatMap((place) => [...(this.items.get(place) ?? [])]));
  }
}

const inList = (list: readonly (string | number)[] | undefined, value: string | number) => !list || list.includes(value);

export function matcher(filter: Filter): (event: NostrEvent) => boolean {
  const { since = 0, until = Infinity } = filter;
  const tags = Object.entries(filter).flatMap(([key, list]) => (key.startsWith("#") ? [{ name: key[1], values: new Set(Array.isArray(list) ? list : []) }] : []));
  return (event) =>
    event.created_at >= since &&
    event.created_at <= until &&
    inList(filter.kinds, event.kind) &&
    inList(filter.ids, event.id) &&
    inList(filter.authors, event.pubkey) &&
    tags.every(({ name, values }) => event.tags.some((tag) => tag[0] === name && values.has(tag[1])));
}

/** What is open on a relay. */
export class Subscriptions<T extends { readonly filter: Filter; matches(event: NostrEvent): boolean }> {
  private readonly places = new Places<T>();

  add = (one: T) => this.places.add(placesIn(one.filter), one);
  delete = (one: T) => this.places.delete(placesIn(one.filter), one);
  matching = (event: NostrEvent): T[] => [...this.places.at(placesOf(event))].filter((one) => one.matches(event));
}

/** What a relay holds, by id. With a `file` it is still there after a restart. */
export class StoredEvents extends Map<string, NostrEvent> {
  private readonly places = new Places<NostrEvent>();
  /** By author, kind and `d`. A new version replaces the one before. */
  private readonly current = new Map<string, NostrEvent>();
  private readonly file: string | undefined;

  constructor(file?: string) {
    super();
    if (!file) return;
    if (existsSync(file)) for (const [id, event] of readLines(file)) this.set(id, event);
    writeFileSync(file, [...this].map(lineOf).join(""));
    this.file = file;
  }

  override set(id: string, event: NostrEvent) {
    this.places.add(placesOf(event), event);
    const address = addressOf(event);
    if (address) this.current.set(address, event);
    if (this.file) appendFileSync(this.file, lineOf([id, event]));
    return super.set(id, event);
  }

  override delete(id: string) {
    const event = this.get(id);
    if (!event) return false;
    this.places.delete(placesOf(event), event);
    const address = addressOf(event);
    if (address && this.current.get(address) === event) this.current.delete(address);
    if (this.file) appendFileSync(this.file, lineOf([id, null]));
    return super.delete(id);
  }

  /** The newest first. */
  matching(filter: Filter): NostrEvent[] {
    const matches = matcher(filter);
    const candidates = filter.ids ? filter.ids.flatMap((id) => this.get(id) ?? []) : [...this.places.at(placesIn(filter))];
    return candidates
      .filter((event) => matches(event) && !isExpired(event))
      .toSorted((a, b) => b.created_at - a.created_at || (a.id < b.id ? -1 : 1));
  }

  versionBefore = (event: NostrEvent) => this.current.get(addressOf(event) ?? "");
}

type Line = readonly [id: string, event: NostrEvent | null];
const lineOf = (line: Line) => `${JSON.stringify(line)}\n`;

function readLines(file: string): ReadonlyMap<string, NostrEvent> {
  const found = new Map<string, NostrEvent>();
  // What follows the last line end was cut off when the process was killed.
  for (const text of readFileSync(file, "utf8").split("\n").slice(0, -1)) {
    const [id, event] = JSON.parse(text) as Line;
    if (event && !isExpired(event)) found.set(id, event);
    else found.delete(id);
  }
  return found;
}
