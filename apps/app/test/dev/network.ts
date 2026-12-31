import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { rootToRecoveryKey } from "@vextr/core";
import type { Picture } from "@/model/demo/data/make";
import { LANGUAGES, NAMES, OFFERS, TALKS, TONGUES, type OfferText, type Tongue } from "./texts";

export type PlannedOffer = OfferText & { readonly to: "friends" | "friends of friends" };
export type PlannedPerson = {
  readonly index: number;
  readonly name: string;
  readonly tongue: Tongue;
  readonly town: string;
  /** The account is made from it. */
  readonly recoveryKey: string;
  /** Null for somebody who only has friends by link or nostr. */
  readonly number: string | null;
  readonly nostrKey: Uint8Array | null;
  readonly portrait: Picture | null;
  readonly contacts: readonly { readonly name: string; readonly number: string }[];
  /** These people opened a link from this person. */
  readonly invited: readonly number[];
  /** Everybody here follows back. */
  readonly follows: readonly number[];
  /** All who end up as friends, however they met. */
  readonly friends: readonly number[];
  readonly offers: readonly PlannedOffer[];
};
export type PlannedChat = {
  readonly guest: number;
  readonly host: number;
  readonly offer: number;
  /** In turns. The guest writes the first one, which is the request. */
  readonly lines: readonly string[];
  readonly answer: "none" | "declined" | "accepted" | "agreed";
};
export type Network = { readonly people: readonly PlannedPerson[]; readonly chats: readonly PlannedChat[] };

const GROUP = 11;
/** One of so many is saved by a lot of others, and there is one taxi for each such part of the network. */
const HUB_EVERY = 50;

/** Numbers from 0 to 1, always the same ones for a seed. */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Made up in ranges of Czech and Slovak mobile numbers. Nothing is ever sent to them. */
const numberOf = (index: number, tongue: Tongue) => (tongue === "sk" ? `+421901${pad(index)}` : `+420601${pad(index)}`);
const outsiderNumber = (index: number) => `+420602${pad(index)}`;
const pad = (index: number) => String(index).padStart(6, "0");

/**
 * Who knows whom: groups of friends that overlap, a few people whom everybody has, and numbers of people who are not on
 * Vextr. The same `count` and `seed` give the same network.
 */
export function planNetwork(count: number, seed = 1): Network {
  const random = randomFrom(seed);
  const chance = (part: number) => random() < part;
  const below = (end: number) => Math.floor(random() * end);
  const pick = <T>(list: readonly T[]): T => list[below(list.length)] as T;
  const secret = (what: string, index: number) => sha256(utf8ToBytes(`vextr dev ${seed} ${what} ${index}`));

  const groups = Math.ceil(count / GROUP);
  const tongues = Array.from({ length: groups }, (): Tongue => (chance(0.6) ? "cs" : chance(0.65) ? "sk" : "en"));
  const towns = tongues.map((tongue) => pick(TONGUES[tongue].towns));
  const basics = Array.from({ length: count }, (_, index) => {
    const home = index % groups;
    const tongue = tongues[home] ?? "cs";
    const isHub = index % HUB_EVERY === 0;
    return {
      index,
      tongue,
      town: towns[home] ?? "Praha",
      name: tongue === "en" ? pick(NAMES.english) : `${pick(NAMES.first)} ${pick(NAMES.last)}`,
      groups: chance(0.5) ? [home, below(groups)] : [home],
      isHub,
      hasPhone: isHub || chance(0.9),
      hasNostr: chance(0.2),
    };
  });

  const saved = basics.map(() => new Set<number>());
  const save = (one: number, other: number) => one !== other && basics[other]?.hasPhone && saved[one]?.add(other);
  for (const one of basics) {
    for (const other of basics) if (other.groups.some((group) => one.groups.includes(group)) && chance(0.75)) save(one.index, other.index);
    for (let i = 0; i < 3; i++) save(one.index, below(count));
    const hub = below(Math.ceil(count / HUB_EVERY)) * HUB_EVERY;
    if (chance(0.7)) save(one.index, hub);
    if (chance(0.4)) save(hub, one.index);
  }

  const friends = basics.map(({ index, hasPhone }) => new Set(hasPhone ? [...(saved[index] ?? [])].filter((other) => saved[other]?.has(index)) : []));
  const befriend = (one: number, other: number) => {
    if (one === other || friends[one]?.has(other)) return false;
    friends[one]?.add(other);
    friends[other]?.add(one);
    return true;
  };
  const invited = basics.map(({ index, hasPhone }) => {
    const guests = Array.from({ length: hasPhone ? (chance(0.15) ? 1 : 0) : 2 }, () => below(count));
    return guests.filter((guest) => befriend(index, guest));
  });
  const follows = basics.map((): number[] => []);
  const onNostr = basics.filter(({ hasNostr }) => hasNostr).map(({ index }) => index);
  for (const one of onNostr) {
    for (const other of [pick(onNostr), pick(onNostr)]) {
      if (!befriend(one, other)) continue;
      follows[one]?.push(other);
      follows[other]?.push(one);
    }
  }

  const people = basics.map(({ groups: own, hasPhone, hasNostr, ...person }): PlannedPerson => {
    const { index, tongue } = person;
    const outsiders = new Map<string, string>();
    const saveOutsider = (id: number) => outsiders.set(outsiderNumber(id), NAMES.outsiders[id % NAMES.outsiders.length] ?? "");
    for (const group of own) for (let i = 0; i < 4; i++) if (chance(0.5)) saveOutsider(group * 4 + i);
    for (let i = below(8); i > 0; i--) saveOutsider(100_000 + below(count * 10));
    if (chance(0.4)) outsiders.set(outsiderNumber(900_000 + Math.floor(index / HUB_EVERY)), "Taxi");
    const offers = Array.from({ length: pick([0, 0, 1, 1, 1, 2, 2, 3]) }, (): PlannedOffer => ({
      ...pick(OFFERS[chance(0.9) ? tongue : pick(LANGUAGES)]),
      to: chance(0.6) ? "friends of friends" : "friends",
    }));
    return {
      ...person,
      recoveryKey: rootToRecoveryKey(secret("account", index).slice(0, 16)),
      number: hasPhone ? numberOf(index, tongue) : null,
      nostrKey: hasNostr ? secret("nostr", index) : null,
      portrait: chance(0.15) ? pick(["tereza", "ondrej"] as const) : null,
      contacts: hasPhone
        ? [
            ...[...(saved[index] ?? [])].flatMap((other) => {
              const { name = "", tongue: theirs = "cs" } = basics[other] ?? {};
              return [{ name: chance(0.7) ? name : (name.split(" ")[0] ?? name), number: numberOf(other, theirs) }];
            }),
            ...[...outsiders].map(([number, name]) => ({ name, number })),
          ]
        : [],
      invited: invited[index] ?? [],
      follows: follows[index] ?? [],
      friends: [...(friends[index] ?? [])],
      offers,
    };
  });

  const chats = people.flatMap(({ index: guest, friends: known, tongue }): PlannedChat[] => {
    const host = people[pick([...known, guest])];
    if (!host || host.index === guest || host.offers.length === 0 || chance(0.4)) return [];
    return [{ guest, host: host.index, offer: below(host.offers.length), lines: pick(TALKS[tongue]), answer: pick(["none", "declined", "accepted", "accepted", "agreed"]) }];
  });
  return { people, chats };
}
