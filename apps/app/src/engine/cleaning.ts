import { batch } from "@preact/signals-core";
import { DAY, unixNow } from "@vextr/core";
import type { State } from "./state";

/** Chats and requests about an offer go on after it ended. */
const KEEP_AFTER_END = 100 * DAY;
/** Relays keep wraps this long, and a new device or relay may send all of them. */
const WRAP_LIFETIME = 40 * DAY;

/** Versions before offers could live longer than 14 days dropped such offers and counted them as read. */
export function readRefusedOffers({ tables, settings }: State) {
  if (settings.local.get("readsLongOffers")) return;
  batch(() => {
    for (const { id } of tables._wrap.rows().values()) tables._wrap.remove(id);
    for (const { id } of tables._cursor.rows().values()) tables._cursor.remove(id);
    settings.local.set("readsLongOffers", true);
  });
}

/** Removes what nothing will read again. */
export function clean({ tables, settings }: State) {
  const now = unixNow();
  if ((settings.local.get("cleanedAt") ?? 0) > now - DAY) return;
  const removeOld = <Row extends { readonly id: string }>(
    table: { rows(): ReadonlyMap<string, Row>; remove(id: string): void },
    isOld: (row: Row) => boolean,
  ) => {
    for (const row of table.rows().values()) if (isOld(row)) table.remove(row.id);
  };
  const drafts = [...tables._draft.rows().values()].flatMap(({ draft }) => draft.photos.map(({ id }) => id));
  const endedOffers = new Set([...tables.offer.rows().values()].flatMap(({ offerId, offer }) => (offer.expiresAt < now - KEEP_AFTER_END ? [offerId] : [])));
  const oldBatches = new Set([...tables.batch.rows().values()].flatMap(({ id, offerId }) => (endedOffers.has(offerId) ? [id] : [])));
  batch(() => {
    removeOld(tables._arrival, ({ body }) => body.expiresAt < now);
    removeOld(tables._version, ({ forgetAt }) => forgetAt < now);
    removeOld(tables._wrap, ({ at }) => at < now - WRAP_LIFETIME);
    removeOld(tables._picture, ({ id, file, uploads, refused }) => (uploads.length + (refused?.length ?? 0) >= file.urls.length && uploads.length > 0 || tables._discarded.get(id) !== undefined) && !drafts.includes(file.encryptedHash));
    removeOld(tables._discarded, ({ id, servers }) => servers.length === 0 && !tables._picture.get(id));
    removeOld(tables.receipt, ({ batch: id }) => oldBatches.has(id));
    removeOld(tables.batch, ({ id }) => oldBatches.has(id));
    removeOld(tables.posted, ({ offerId }) => endedOffers.has(offerId));
    removeOld(tables.token, ({ expiresAt }) => expiresAt < now - WRAP_LIFETIME);
    settings.local.set("cleanedAt", now);
  });
}
