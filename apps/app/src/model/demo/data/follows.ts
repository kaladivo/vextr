import type { Follow } from "../../nostr";

const NAMES = ["Alžběta", "Bitcoin Meetup Brno", "Dušan", "fiatjaf jr.", "Hanka", "Honza", "Matúš", "Nina", "Ota", "Ruby", "Sam", "Šimon"];

const follow = (name: string, id: string): Follow => ({
  id: `follow-${id}`,
  name,
  npub: `npub1demo${id.padEnd(50, "x")}q8d`,
  chosen: name === "Sam" || name === "Hanka",
  isAdded: false,
  isFriend: name === "Sam",
});

export const FOLLOWS = NAMES.map((name, i) => follow(name, String(i)));

/** In lists that only the signer opens. */
export const PRIVATE = ["Barbora", "Teta Jana"].map((name) => follow(name, name));
export const LINKY = ["Kája", "Vojta z práce"].map((name) => follow(name, name));
