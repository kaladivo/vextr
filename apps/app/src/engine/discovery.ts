import { batch, computed, effect } from "@preact/signals-core";
import {
  buildDiscovery,
  buildDiscoveryRemoval,
  DAY,
  discoveryTime,
  HOUR,
  judgeContact,
  KIND,
  parseAttestation,
  parseDiscovery,
  query,
  randomBelow,
  resolveDiscoveries,
  tagValue,
  unixNow,
  type Filter,
  type Identifier,
  type Lane,
  type NostrEvent,
  type RelayUrl,
} from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import type { Checks } from "./checks";
import type { Friends } from "./friends";
import { createLoop, view } from "./reactive";
import { wasTaken, type Relays } from "./relays";
import type { State } from "./state";
import { rowId } from "./storage/tables";

const PUBLISH_AGAIN = 30 * DAY;
/** At most, between two events that are there already. */
const PUBLISH_PAUSE = 5 * HOUR;
const LOOK_AGAIN = 6 * HOUR;
/**
 * Everyone downloads all of them, so no relay learns who looks for whom. With more of them only those of my contacts are
 * asked for. A relay is read up to twice as far, so junk does not hide that there are more.
 */
const MAX_EVENTS = 10_000;
/** In milliseconds, while somebody waits for the answer. */
const HURRY = { patience: 2000, timeout: 10_000 };

/** Finds the people I know among everyone on Vextr, and lets them find me. */
export function createDiscovery(state: State, relays: Relays, friends: Friends, checks: Checks) {
  const { tables, settings, attestations, publicInbox, attesters, keys, minute, roles } = state;

  /** My key that somebody known by this identifier can recognise: with my number for a phone contact, with my npub for a follow. */
  function ownFor(identifier: Identifier): Identifier | null {
    const scheme = identifier.slice(0, identifier.indexOf(":"));
    const main = settings.shared.get("mainPhone");
    const mine = attestations.value.map((own) => own.identifier).filter((own) => own.startsWith(scheme));
    return mine.find((own) => rowId(own) === main) ?? mine[0] ?? null;
  }

  /** `content` is what stands in my event for an identifier, apart from its time. */
  const announcements = view(() =>
    attestations.value.map((own) => ({ ...own, content: [own.attestation.event.id, ...publicInbox.value].join(" ") })),
  );

  /** Stored before sending, so that whatever comes later is newer for the relays. */
  function nextTime(identifier: Identifier, addressees: readonly RelayUrl[]): number {
    const id = rowId(identifier);
    const before = tables.identity.get(id)?.announced;
    const at = discoveryTime(unixNow(), before?.at ?? null);
    tables.identity.change(id, { announced: { ...before, at, relays: [...new Set([...(before?.relays ?? []), ...addressees])] } });
    return at;
  }

  const announcedOf = (identifier: Identifier) => tables.identity.get(rowId(identifier))?.announced;

  /**
   * One at a time. What I confirmed just now goes out at once, and everything else with hours in between, or relays would
   * see which identifiers belong to one person.
   */
  async function publish(): Promise<boolean> {
    const now = unixNow();
    const published = settings.local.get("published") ?? {};
    const due = announcements.value.filter(({ content }) => (published[content] ?? 0) <= now - PUBLISH_AGAIN);
    const isPause = (settings.local.get("publishAfter") ?? 0) > now;
    const confirmed = due.find(({ identifier, attestation }) => announcedOf(identifier)?.verifiedAt !== attestation.verifiedAt);
    const next = confirmed ?? (isPause ? undefined : due[randomBelow(Math.max(1, due.length))]);
    if (!next) return true;

    const { identifier, attestation, content } = next;
    const [key, named] = [keys.discovery(identifier), publicInbox.value];
    const event = buildDiscovery(secp, key, attestation, named, nextTime(identifier, named));
    /** Not when another device of mine gave the identifier up while this waited for its turn. */
    const isWanted = () => relays.maySend() && announcements.value.some((one) => one.content === content);
    if (!wasTaken(await Promise.all(relays.publish(named, event, { lane: { inbox: key }, isWanted })))) return false;
    batch(() => {
      const announced = announcedOf(identifier);
      if (announced) tables.identity.change(rowId(identifier), { announced: { ...announced, verifiedAt: attestation.verifiedAt } });
      const current = Object.entries(published).filter(([known]) => announcements.value.some((one) => one.content === known));
      settings.local.set("published", { ...Object.fromEntries(current), [content]: unixNow() });
      settings.local.set("publishAfter", unixNow() + HOUR + randomBelow(PUBLISH_PAUSE));
    });
    return true;
  }

  /** Identifiers I gave up while relays still show them, until they would forget them by themselves. */
  const withdrawals = view(() =>
    [...tables.identity.rows().values()].flatMap(({ identifier, attestation: event, announced, removed }) => {
      const attestation = removed && announced && event ? parseAttestation(secp, event, attesters, minute.value) : null;
      return attestation && announced && announced.relays.length > 0 ? [{ identifier, attestation, relays: announced.relays }] : [];
    }),
  );

  /** Every relay has to take it, because one that missed it goes on showing me. */
  async function withdraw(): Promise<boolean> {
    const results = await Promise.all(
      withdrawals.value.map(async ({ identifier, attestation, relays: holders }) => {
        const key = keys.discovery(identifier);
        const at = nextTime(identifier, []);
        const answers = await Promise.all(relays.publish(holders, buildDiscoveryRemoval(secp, key, attestation, at), { lane: { inbox: key }, isWanted: () => relays.maySend() }));
        const left = answers.filter(({ status }) => status !== "accepted").map(({ relay }) => relay);
        // Unless the user came back in the meantime, and a newer event is out.
        const now = tables.identity.get(rowId(identifier));
        if (now?.removed && now.announced?.at === at) tables.identity.change(now.id, { announced: { at, relays: left } });
        return left.length === 0;
      }),
    );
    return results.every(Boolean);
  }

  /** Finds those of my contacts who are on Vextr. False when no relay answered. In a hurry, slow relays are asked again later. */
  async function look(isHurried = false): Promise<boolean> {
    const pool = relays.pool();
    if (!pool) return false;
    const { contacts } = friends.context.value;
    const mine = attestations.value.map(({ attestation }) => attestation);
    const hashes = new Set([...contacts.keys(), ...mine.map(({ hash }) => hash)]);
    const maxEvents = state.config.maxDiscoveries ?? MAX_EVENTS;
    const parse = (event: NostrEvent) => parseDiscovery(secp, event, attesters, unixNow());
    const load = (lane: Lane, filter: Filter) =>
      // Without junk, which costs nothing and would make everybody ask by hash.
      query(pool, { lane, relays: roles.value.inbox, filter: { ...filter, kinds: [KIND.discovery] }, isWanted: (event) => parse(event) !== null, maxEvents, ...(isHurried && HURRY) });

    const everyone = await load("discovery", {});
    // The rest would stay unnoticed, so then the relays do learn whom I look for, but not which key of mine asks.
    const loadKnown = () =>
      Promise.all([
        load("contacts", { "#d": [...contacts.keys()] }),
        ...attestations.value.map(({ identifier, attestation }) => load({ inbox: keys.discovery(identifier) }, { "#d": [attestation.hash] })),
      ]);
    const answers = everyone.events.length >= maxEvents ? await loadKnown() : [everyone];
    const events = answers.flatMap((answer) => answer.events);
    const isIncomplete = answers.some(({ problems }) => problems.length > 0);
    if (isIncomplete && isHurried) looking.wake();
    if (isIncomplete && events.length === 0) return false;

    const wanted = events.filter((event) => hashes.has(tagValue(event, "d") ?? ""));
    const found = resolveDiscoveries(wanted.flatMap((event) => parse(event) ?? []));
    checks.report([...found.values()].map(({ attestation }) => attestation));
    batch(() => {
      for (const { attestation, pubkey, relays: named, hash } of found.values()) {
        // My own number can be in my address book, too.
        if (mine.some((own) => own.hash === hash)) continue;
        const verdict = judgeContact(attestation, friends.context.value);
        const own = verdict.type === "contact" ? ownFor(verdict.identifier) : null;
        if (verdict.type !== "contact" || !own) continue;
        const { identifier, verifiedAt } = verdict;
        friends.addFound({ identifier, verifiedAt, peer: pubkey, relays: named }, own);
      }
    });
    settings.local.set("discoveredAt", unixNow());
    return true;
  }

  const publishing = createLoop(async () => !relays.maySend() || publish(), { delay: 500 });
  const withdrawing = createLoop(async () => !relays.maySend() || withdraw());
  const looking = createLoop(async () => !relays.pool() || look(), { delay: 1000 });

  return {
    look,
    lookSoon: looking.wake,
    lookNow: () => look(true),
    start() {
      const stopPublishing = effect(() => {
        void [announcements.value, minute.value, relays.maySend()];
        publishing.wake();
      });
      const stopWithdrawing = effect(() => {
        if (relays.maySend() && withdrawals.value.length > 0) withdrawing.wake();
      });
      const stopLooking = effect(() => {
        void minute.value;
        const hasReason = friends.context.value.contacts.size > 0 || attestations.value.length > 0;
        if (hasReason && (settings.local.get("discoveredAt") ?? 0) < unixNow() - LOOK_AGAIN) looking.wake();
      });
      return () => {
        stopPublishing();
        stopWithdrawing();
        stopLooking();
      };
    },
    /** No relay shows an identifier that I gave up. */
    isWithdrawn: computed(() => withdrawals.value.length === 0),
    stop() {
      publishing.stop();
      withdrawing.stop();
      looking.stop();
    },
  };
}
export type DiscoveryLoop = ReturnType<typeof createDiscovery>;
