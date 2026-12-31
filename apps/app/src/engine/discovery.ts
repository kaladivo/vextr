import { batch, effect } from "@preact/signals-core";
import {
  buildDiscovery,
  buildDiscoveryRemoval,
  DAY,
  HOUR,
  judgeContact,
  KIND,
  parseDiscovery,
  query,
  resolveDiscoveries,
  unixNow,
  type Discovery,
  type Identifier,
} from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import type { Friends } from "./friends";
import { createLoop } from "./reactive";
import { wasTaken, type Relays } from "./relays";
import type { State } from "./state";
import { rowId } from "./storage/tables";

const PUBLISH_AGAIN = 30 * DAY;
const LOOK_AGAIN = 6 * HOUR;
/** Everyone downloads all of them, so no relay learns who looks for whom. With more users this has to change. */
const MAX_EVENTS = 20_000;

/** Finds the people I know among everyone on Vextr, and lets them find me. */
export function createDiscovery(state: State, relays: Relays, friends: Friends) {
  const { settings, attestations, publicInbox, attesters, keys, roles } = state;

  /** My key that somebody known by this identifier can recognise: with my number for a phone contact, with my npub for a follow. */
  function ownFor(identifier: Identifier): Identifier | null {
    const scheme = identifier.slice(0, identifier.indexOf(":"));
    const main = settings.shared.get("mainPhone");
    const mine = attestations.value.map((own) => own.identifier).filter((own) => own.startsWith(scheme));
    return mine.find((own) => rowId(own) === main) ?? mine[0] ?? null;
  }

  async function publish(): Promise<boolean> {
    const published = settings.local.get("published") ?? {};
    const results = await Promise.all(
      attestations.value.map(async ({ identifier, attestation }) => {
        const content = [attestation.event.id, ...publicInbox.value].join(" ");
        if ((published[content] ?? 0) > unixNow() - PUBLISH_AGAIN) return [content, published[content] ?? 0] as const;
        const key = keys.discovery(identifier);
        const event = () => buildDiscovery(secp, key, attestation, publicInbox.value, unixNow());
        const isPublished = wasTaken(await Promise.all(relays.publish(publicInbox.value, event, { lane: { inbox: key } })));
        return isPublished ? ([content, unixNow()] as const) : null;
      }),
    );
    settings.local.set("published", Object.fromEntries(results.flatMap((result) => (result ? [result] : []))));
    return results.every(Boolean);
  }

  /** Returns those of my contacts who are on Vextr. Null when no relay answered. */
  async function look(): Promise<ReadonlyMap<Identifier, Discovery> | null> {
    const pool = relays.pool();
    if (!pool) return null;
    const { events, problems } = await query(pool, {
      lane: "discovery",
      relays: roles.value.inbox,
      filter: { kinds: [KIND.discovery] },
      maxEvents: MAX_EVENTS,
    });
    if (events.length === 0 && problems.length > 0) return null;
    const { contacts } = friends.context.value;
    const wanted = events.filter(({ tags }) => tags.some(([name, hash]) => name === "d" && hash !== undefined && contacts.has(hash)));
    const found = resolveDiscoveries(wanted.flatMap((event) => parseDiscovery(secp, event, attesters, unixNow()) ?? []));
    batch(() => {
      for (const { attestation, pubkey, relays: named } of found.values()) {
        const verdict = judgeContact(attestation, friends.context.value);
        const own = verdict.type === "contact" ? ownFor(verdict.identifier) : null;
        if (verdict.type !== "contact" || !own) continue;
        const { identifier, verifiedAt } = verdict;
        friends.addFound({ identifier, verifiedAt, peer: pubkey, relays: named }, own);
      }
    });
    settings.local.set("discoveredAt", unixNow());
    return new Map([...found.values()].flatMap((one) => {
      const identifier = contacts.get(one.hash);
      return identifier ? [[identifier, one] as const] : [];
    }));
  }

  const publishing = createLoop(async () => !relays.pool() || publish(), { delay: 500 });
  const looking = createLoop(async () => !relays.pool() || (await look()) !== null, { delay: 1000 });

  return {
    look,
    lookSoon: looking.wake,
    start() {
      const stopPublishing = effect(() => {
        void [attestations.value, publicInbox.value];
        publishing.wake();
      });
      const stopLooking = effect(() => {
        void state.minute.value;
        const isKnown = friends.context.value.contacts.size > 0;
        if (isKnown && (settings.local.get("discoveredAt") ?? 0) < unixNow() - LOOK_AGAIN) looking.wake();
      });
      return () => {
        stopPublishing();
        stopLooking();
      };
    },
    /** Nobody finds me by this identifier any more. */
    async withdraw(identifier: Identifier, hash: string) {
      const key = keys.discovery(identifier);
      await Promise.all(relays.publish(publicInbox.value, buildDiscoveryRemoval(secp, key, hash, unixNow()), { lane: { inbox: key } }));
    },
    stop() {
      publishing.stop();
      looking.stop();
    },
  };
}
export type DiscoveryLoop = ReturnType<typeof createDiscovery>;
