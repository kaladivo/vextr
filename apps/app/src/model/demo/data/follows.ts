import type { Follow } from "../../nostr";

const NAMES = ["Alžběta", "Bitcoin Meetup Brno", "Dušan", "fiatjaf jr.", "Hanka", "Honza", "Matúš", "Nina", "Ota", "Ruby", "Sam", "Šimon"];

export const FOLLOWS: readonly Follow[] = NAMES.map((name, i) => ({
  id: `follow-${i}`,
  name,
  npub: `npub1demo${String(i).padEnd(50, "x")}q8d`,
  chosen: name === "Sam" || name === "Hanka",
  isFriend: name === "Sam",
}));
