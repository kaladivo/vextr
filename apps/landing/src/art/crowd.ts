import type { Look } from "../../../app/src/ui/people/look";
import type { Point } from "../route";
import { cast, person } from "./people";

export type Via = "eva" | "tomas" | "jana";
export type PlacedOffer = {
  readonly side: "sells" | "buys" | "offers" | "needs";
  readonly kind: "bitcoin" | "item" | "service";
  readonly amount?: "sale" | "purchase";
};
type Known = { readonly via: Via; readonly offer?: PlacedOffer } | { readonly friend: "friend" | "number" };

/** `x` is the middle of a person and `top` the upper end, in a field of 2000 x 580. */
type Placed = { readonly who: Look; readonly x: number; readonly top: number; readonly size: number; readonly known?: Known };

const middle = (who: Look, x: number, top: number, known?: Known): Placed => ({ who, x, top, size: 200, known });
const front = (who: Look, x: number, top: number, known?: Known): Placed => ({ who, x, top, size: 236, known });

export const you: Placed = { ...front(cast.you, 872, 300), size: 246 };
export const friends: Readonly<Record<Via, Placed>> = {
  eva: front(cast.eva, 1108, 314, { friend: "friend" }),
  tomas: front(cast.flaps, 1346, 306, { friend: "friend" }),
  jana: front(cast.curls, 638, 316, { friend: "friend" }),
};
export const sellerOffer: PlacedOffer = { side: "sells", kind: "bitcoin", amount: "sale" };
export const seller = middle(cast.friend, 990, 164, { via: "eva", offer: sellerOffer });

const background = [
  cast.curls,
  cast.cap,
  cast.mop,
  cast.flaps,
  cast.beret,
  cast.phones,
  cast.crop,
  cast.beanie,
  cast.bobble,
  cast.bucket,
  cast.muffs,
].map((who, index): Placed => ({ who, x: 30 + index * 194 + (index % 2) * 12, top: 62 + (index % 3) * 10, size: 168 }));

/** From back to front. */
export const crowd: readonly Placed[] = [
  ...background,
  middle(cast.muffs, 92, 178),
  middle(cast.duskMop, 300, 186, { via: "jana", offer: { side: "offers", kind: "service" } }),
  middle(cast.phones, 522, 172, { via: "jana" }),
  middle(cast.someone, 752, 180, { via: "jana", offer: { side: "needs", kind: "service" } }),
  seller,
  middle(cast.bobble, 1226, 182, { via: "eva", offer: { side: "buys", kind: "bitcoin", amount: "purchase" } }),
  middle(cast.beret, 1462, 172, { via: "tomas", offer: { side: "sells", kind: "item" } }),
  middle(cast.crop, 1690, 184, { via: "tomas" }),
  middle(cast.roseCap, 1906, 176),
  front(cast.clayBeanie, -60, 306),
  front(cast.bucket, 172, 314, { friend: "number" }),
  front(cast.cap, 404, 306, { friend: "friend" }),
  friends.jana,
  friends.eva,
  friends.tomas,
  front(cast.mop, 1580, 314, { friend: "number" }),
  front(cast.phones, 1812, 306, { friend: "friend" }),
  front(cast.muffs, 2050, 312),
  you,
];

/** Where the thread is pinned on a coat. */
export const pinOf = ({ x, top, size }: Placed): Point => [x, Math.round(top + size * (top > 250 ? 0.9 : 0.86))];

const spreadDelay = ({ x, known }: Placed) => Math.round(Math.abs(x - you.x) * 0.9 + (known && "via" in known ? 350 : 60));

export const crowdPicture = crowd
  .map((one, index) => {
    const place = `transform="translate(${one.x - one.size / 2} ${one.top}) scale(${(one.size / 48).toFixed(4)})"`;
    const attributes = one.known
      ? `class="reach" data-person="${index}" style="--wait:${spreadDelay(one)}ms"`
      : one === you
        ? ""
        : 'class="ghost"';
    return `<g ${attributes} ${place}>${person(one.who)}</g>`;
  })
  .join("");
