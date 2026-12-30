import type { Connection, PersonToAsk } from "../../shared";
import type { FriendSource } from "../../people";
import type { StoredPerson } from "../state";
import { photo } from "./make";

const FIRST = [
  "Adam", "Alžbeta", "Barbora", "Daniel", "Dorota", "Filip", "Hana", "Ivan", "Jakub", "Karolína", "Lenka", "Lukáš",
  "Magda", "Matej", "Nikola", "Oldřich", "Petra", "Radek", "Silvia", "Šimon", "Veronika", "Vojtěch", "Zuzana", "Žofie",
];
const LAST = [
  "Beneš", "Čech", "Dudek", "Fiala", "Hudák", "Jaroš", "Kubiš", "Moravec", "Němec", "Oravec", "Říha", "Šebesta",
];

/** Made up. The middle zeros keep them away from numbers that people have. */
const phoneNumber = (index: number) =>
  `${index % 4 === 3 ? "+421 900" : "+420 777"} 000 ${String(index + 100).padStart(3, "0")}`;

const npub = (name: string) => `npub1demo${name.padEnd(50, "0")}zz9k`;

function person(id: string, name: string, index: number, sources: readonly FriendSource[] = [], change: Partial<StoredPerson> = {}): StoredPerson {
  const isKnownByPhone = sources.length === 0 || sources.includes("phone");
  return {
    id,
    name,
    number: isKnownByPhone ? phoneNumber(index) : null,
    npub: sources.includes("nostr") ? npub(id) : null,
    leftOut: false,
    connects: isKnownByPhone,
    friend: sources.length > 0 ? { sources, isWaiting: false } : null,
    ...change,
  };
}

/** Index 0 to 9 is free for people who are written out here. */
const NAMED: readonly StoredPerson[] = [
  person("eva", "Eva Dvořáková", 0),
  person("tomas", "Tomáš Hruška", 1, ["phone", "nostr"]),
  person("jana", "Jana Kováčová", 2),
  person("marek", "Marek Šimek", 3, ["phone"]),
  person("taxi", "Taxi AAA", 4, [], { leftOut: true }),
  person("boss", "Šéf", 5, [], { leftOut: true }),
  person("lucie", "Lucie Benešová", 6, ["phone"]),
  person("kuba", "Kuba z lezení", 7, ["qr"]),
  person("sam", "Sam Whitfield", 8, ["nostr"]),
  person("ema", "Ema Balážová", 9, ["phone"], { friend: { sources: ["phone"], isWaiting: true } }),
];

function madeUp(count: number, sources: readonly FriendSource[], from: number): StoredPerson[] {
  return Array.from({ length: count }, (_, i) => {
    const index = from + i;
    const name = `${FIRST[(index * 7) % FIRST.length]} ${LAST[(index * 5 + Math.floor(index / 24)) % LAST.length]}`;
    return person(`person-${index}`, name, index, sources);
  });
}

export const FEW_PEOPLE = NAMED.filter(({ id }) => ["eva", "tomas", "jana", "kuba"].includes(id));
/** 38 friends, one who has not answered, and 214 contacts. */
export const PEOPLE = [...NAMED, ...madeUp(33, ["phone"], 10), ...madeUp(210, [], 43)];
export const MANY_PEOPLE = [...PEOPLE, ...madeUp(1500, [], 253)];

/** The same people before any lookup. */
export const ADDRESS_BOOK: readonly StoredPerson[] = PEOPLE.filter(({ number }) => number).map((item) => ({
  ...item,
  npub: null,
  leftOut: false,
  connects: false,
  friend: null,
}));

/** What the lookup finds out. */
export function lookedUp(people: readonly StoredPerson[]): readonly StoredPerson[] {
  const known = new Map(PEOPLE.map((item) => [item.id, item]));
  return people.map((item) => {
    if (item.number === null || item.leftOut) return item;
    const { friend = null } = known.get(item.id) ?? {};
    return { ...item, connects: true, friend: item.friend ?? friend };
  });
}

function toAsk(id: string): PersonToAsk {
  const found = NAMED.find((item) => item.id === id);
  if (!found) throw new Error(`Nobody in the sample data is called ${id}`);
  return { id, name: found.name.split(" ")[0] ?? found.name, phone: found.number };
}

/** Ways an offer can come. */
export const through = {
  friend: { via: "friend", circle: "own" },
  myNumber: { via: "my number", circle: "my-number" },
  contact: (id: string): Connection => ({ via: "contact", circle: `contact-${id}`, person: { ...toAsk(id), name: id === "taxi" ? "Taxi AAA" : toAsk(id).name } }),
  friendOf: (id: string): Connection => ({ via: "friend of", circle: `friend-${id}`, person: toAsk(id) }),
  bitcoiners: { via: "club", circle: "club-bitcoiners", name: "Brno Bitcoin klub", picture: photo("bitcoiners") },
  cyclists: { via: "club", circle: "club-cyclists", name: "Cyklo Vysočina", picture: photo("cyclists") },
  unproven: { via: "unproven" },
} as const satisfies Record<string, Connection | ((id: string) => Connection)>;
