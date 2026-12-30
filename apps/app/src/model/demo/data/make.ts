import type { AvatarSeed, Photo, Seconds } from "../../shared";
import pictures from "./pictures.json";

export type Picture = keyof typeof pictures;

export const isPicture = (id: string): id is Picture => id in pictures;

export function pictureUri(id: string): string | null {
  return isPicture(id) ? pictures[id].uri : null;
}

export function photo(id: Picture): Photo {
  const { width, height, blurhash } = pictures[id];
  return { id, width, height, blurhash };
}

export const now = (): Seconds => Math.floor(Date.now() / 1000);
export const MINUTE = 60;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** The next `weekday` (0 is Sunday) at this hour, at least a day from now. */
export function next(weekday: number, hour: number, minute = 0): Seconds {
  const date = new Date(Date.now() + DAY * 1000);
  date.setDate(date.getDate() + ((weekday - date.getDay() + 7) % 7));
  date.setHours(hour, minute, 0, 0);
  return date.getTime() / 1000;
}

/** Always the same drawing for the same name. */
export function avatar(name: string): AvatarSeed {
  let hash = 0x811c9dc5;
  const bytes = Array.from({ length: 7 }, (_, i) => {
    for (const char of `${name}/${i}`) hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 0x01000193) >>> 0;
    return ((hash >>> 13) & 0xff).toString(16).padStart(2, "0");
  });
  return bytes.join("");
}

let lastId = 0;
export const newId = (what: string) => `${what}-${++lastId}`;


