import { computed } from "@preact/signals-core";
import {
  bodiesToFollow,
  compareOffers,
  crowdedCircles,
  DAY,
  hexToBytes,
  mergeArrivals,
  type Arrival,
  type Hex,
  type OwnOffer,
  type ReceivedOffer,
  type StoredOffer,
} from "@vextr/core";
import { groups, remember } from "./reactive";
import type { State } from "./state";
import type { RowOf } from "./storage/tables";

/** New offers of one circle that are kept for each day. */
export const MAX_NEW_OFFERS = 50;

export const dayOf = (seconds: number) => Math.floor(seconds / DAY);

/** Mine and theirs, computed from the tables. */
export function createOffersState({ tables, keys, readers, minute, trusted }: State) {
  // Mine

  const versions = groups(() => tables.offer.rows().values(), ({ offerId }) => offerId);
  const generations = groups(() => tables.generation.rows().values(), ({ offerId }) => offerId);
  const winner = (rows: readonly RowOf<"offer">[]) => rows.reduce((best, row) => (isNewer(row, best) ? row : best));
  const mine = computed((): ReadonlyMap<Hex, OwnOffer> =>
    new Map(
      [...versions.value].map(([id, rows]) => {
        const { offer, audience } = winner(rows);
        const own = (generations.value.get(id) ?? []).map(({ generationId, time, relays }) => ({ id: generationId, time, relays }));
        return [id, { offer, audience, generations: own }];
      }),
    ),
  );
  /** By the key that signs the offer. */
  const mineByPubkey = computed(() => new Map([...mine.value.values()].map((own) => [keys.offer(own.offer.id).pk, own])));

  // Theirs

  const arrivalOf = remember(({ offer, body, sentAt }: RowOf<"_arrival">): Omit<Arrival, "reader"> => ({
    offerPubkey: offer,
    body: { key: { sk: hexToBytes(body.sk), pk: body.pk }, relays: body.relays, expiresAt: body.expiresAt },
    sentAt,
  }));
  /** Without those that came through a circle I am no longer in. */
  const arrivals = computed((): readonly Arrival[] =>
    [...tables._arrival.rows().values()].flatMap((row) => {
      const reader = readers.value.get(row.circle);
      return reader && row.body.expiresAt > minute.value && !mineByPubkey.value.has(row.offer) ? [{ ...arrivalOf(row), reader }] : [];
    }),
  );
  const received = computed((): ReadonlyMap<Hex, ReceivedOffer> => mergeArrivals(arrivals.value));
  const storedByOffer = computed(() => new Map([...tables._version.rows().values()].map((row) => [row.offer, row])));
  const storedOf = (offer: Hex): (StoredOffer & { readonly seenAt: number }) | null => storedByOffer.value.get(offer) ?? null;
  /** By the key of the body: which offers claim it. */
  const bodies = computed(() =>
    [...received.value.values()].flatMap((offer) =>
      bodiesToFollow(storedOf(offer.offerPubkey), offer).map((body) => ({ ...body, relays: trusted(body.relays), offer: offer.offerPubkey })),
    ),
  );

  const crowded = computed(() => crowdedCircles(arrivals.value, minute.value));
  /** Circles that brought more today than is kept. */
  const capped = computed((): ReadonlySet<Hex> => {
    const today = dayOf(minute.value);
    const counts = new Map<Hex, number>();
    for (const { circle, sentAt } of tables._arrival.rows().values()) {
      if (dayOf(sentAt) === today) counts.set(circle, (counts.get(circle) ?? 0) + 1);
    }
    return new Set([...counts].flatMap(([circle, count]) => (count >= MAX_NEW_OFFERS ? [circle] : [])));
  });

  return { mine, mineByPubkey, received, storedOf, bodies, crowded, capped };
}
export type OffersState = ReturnType<typeof createOffersState>;

/** Only friends have my circle and my mailbox. */
export const isFromFriend = ({ readers }: ReceivedOffer) => readers.some(({ route }) => route.via === "own");

/** All my devices pick the same one, as readers do. */
function isNewer(a: RowOf<"offer">, b: RowOf<"offer">): boolean {
  const difference = compareOffers(a.offer, b.offer);
  return difference === 0 ? a.id < b.id : difference < 0;
}
