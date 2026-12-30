import type { Look } from "../people/look";
import { type Cut } from "../people/look";

/** Actors for the pictures of the app. None of them is anyone the app found. */
const actor = (
  papers: number,
  top: number,
  coat: number,
  cut: Cut,
  hair: number,
  tilt: Look["tilt"] = 0,
  hat = papers,
): Look => ({ papers, top, coat, cut, hair, tilt, hat });

export const cast = {
  greenBobble: actor(0, 0, 0, "buttons", 1, 0, 2),
  redHelmet: actor(3, 7, 3, "pocket", 2, 1, 1),
  mossCrop: actor(2, 2, 2, "stripes", 0, -1),
  stoneCurls: actor(5, 5, 0, "buttons", 0, -1),
  beret: actor(4, 4, 4, "plain", 3, -1, 1),
  earFlaps: actor(7, 10, 2, "stripes", 2, 1, 6),
  pineMop: actor(4, 9, 4, "buttons", 1),
  leftSeller: actor(4, 9, 4, "plain", 1, 1),
  rightSeller: actor(2, 1, 0, "buttons", 2, -1, 1),
  middleSeller: actor(6, 10, 2, "plain", 0, 0, 0),
  ghostCap: actor(0, 1, 0, "plain", 0, 1),
  ghostCurls: actor(0, 5, 2, "plain", 0, -1),
} as const;
