import { batch, computed, effect } from "@preact/signals-core";
import {
  bytesToHex,
  circleGrant,
  friendMessagesDue,
  friendStep,
  friendWrap,
  inboxRelaysFor,
  isMutual,
  judgeHello,
  markSent,
  needsNewEpoch,
  newFriend,
  parseFriendMessage,
  randomBelow,
  receiveGrant,
  receiveHello,
  startEpoch,
  unixNow,
  type Epoch,
  type Friend,
  type FriendContext,
  type FriendMessage,
  type Hex,
  type Identifier,
  type Verdict,
} from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import { sorted } from "@/model/list";
import type { FriendQuestion } from "@/model/people";
import { prospectOf } from "./hellos";
import { createLoop, remember } from "./reactive";
import { takenByOne, type Relays } from "./relays";
import type { State } from "./state";
import { rowId, type RowOf } from "./storage/tables";

const RETRY = 30_000;
/** A new circle that went to everyone at once would show a relay who my friends are. */
const CIRCLE_SPREAD = 3 * 60_000;

type HelloRow = RowOf<"_hello">;

/** Decides who becomes a friend, and keeps everyone in the possession of my current circle. */
export function createFriends(state: State, relays: Relays, onFriend: () => void) {
  const { tables, keys, friendOf, friends, attestationsIn, tokens, epoch, sentTo, myRelays, namedInbox, attestations, peopleByPeer } = state;

  const messageOf = remember(({ inbox, rumor }: HelloRow) => ({ message: parseFriendMessage(secp, rumor, keys.discovery(inbox)) }));
  /** People say hello in any order, but the first one to use a token gets it. */
  const hellos = computed(() =>
    sorted([...tables._hello.rows().values()].flatMap((row) => {
      const { message } = messageOf(row);
      return message ? [{ id: row.id, own: row.inbox, rumor: row.rumor, message }] : [];
    }), (a, b) => a.rumor.created_at - b.rumor.created_at),
  );

  const context = computed((): FriendContext => ({
    friends: friends.value,
    contacts: new Map(
      [...tables.contact.rows().values()].flatMap(({ identifier, hashes }) => Object.values(hashes ?? {}).map((hash) => [hash, identifier] as const)),
    ),
    tokens: tokens.value,
  }));

  type HelloItem = (typeof hellos.value)[number];
  function judge({ own, rumor, message }: HelloItem): Verdict | null {
    if (message.type !== "hello") return null;
    return judgeHello(rumor.pubkey, own, message, attestationsIn(message), context.value, unixNow());
  }

  /** What only the user can decide. */
  const pending = computed(() =>
    hellos.value.flatMap((hello) => {
      const verdict = tables.refusal.get(rowId(hello.rumor.pubkey)) ? null : judge(hello);
      const question = verdict && questionOf(hello.id, verdict);
      return question ? [{ hello, verdict, question }] : [];
    }),
  );
  const questions = computed(() => pending.value.map(({ question }) => question));

  function questionOf(id: string, verdict: Verdict): FriendQuestion | null {
    if (verdict.type === "invited" && verdict.isLate) return { type: "late code", id, name: verdict.name ?? "" };
    if (verdict.type !== "new key") return null;
    const { peer, identifier } = verdict.friend;
    const { id: friendId = peer, name = "" } = peopleByPeer.value.get(peer) ?? {};
    return { type: "new key", id, friend: { id: friendId, name }, source: identifier?.startsWith("nostr:") ? "nostr" : "phone" };
  }

  // Storing

  /** Writes only what is different, so that it does not undo what another device changed, also in a row that is new only here. */
  function save(friend: Friend, name?: string) {
    const { peer, own, relays: named, grant } = friend;
    const id = rowId(peer);
    const stored = { ...friend, grant: grant && { ...grant, seed: bytesToHex(grant.seed) }, ...(name !== undefined && { name }) };
    const before = tables.friend.get(id);
    const changes = Object.entries(stored).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(before?.[key as keyof typeof before] ?? (typeof value === "boolean" ? false : null)),
    );
    if (!before) tables.friend.put(id, { ...Object.fromEntries(changes), peer, own, relays: named });
    else if (changes.length > 0) tables.friend.change(id, Object.fromEntries(changes));
  }

  function accept(hello: HelloItem, verdict: Verdict) {
    const { own, rumor, message } = hello;
    if (message.type !== "hello") return;
    const known = { peer: rumor.pubkey, own, relays: message.relays };
    if (verdict.type === "contact") save(newFriend({ ...known, identifier: verdict.identifier, verifiedAt: verdict.verifiedAt }));
    if (verdict.type === "new key") {
      const { peer, identifier } = verdict.friend;
      const name = tables.friend.get(rowId(peer))?.name ?? "";
      tables.friend.change(rowId(peer), { removed: true });
      save(newFriend({ ...known, identifier, verifiedAt: verdict.verifiedAt }), name);
    }
    if (verdict.type === "invited") {
      // Somebody who comes back keeps the name I chose.
      save(newFriend({ ...known, identifier: null, verifiedAt: null }), tables.friend.get(rowId(rumor.pubkey))?.name ?? verdict.name ?? "");
      spendToken(hello);
    }
  }

  function spendToken({ rumor, message }: HelloItem) {
    if (message.type !== "hello" || !message.token || !tables.token.get(rowId(message.token))) return;
    const id = rowId(message.token, rumor.pubkey);
    if (!tables.tokenUse.get(id)) tables.tokenUse.put(id, { token: message.token, peer: rumor.pubkey, sentAt: rumor.created_at });
  }

  /** Or my offers would still go through their number to everyone who saved it, and to them. */
  function leaveOut(identifier: Identifier | null) {
    if (identifier) tables.contact.change(rowId(identifier), { leftOut: true });
  }

  /** Somebody I left out stays a contact, also when they say hello. */
  const isLeftOut = (identifier: Identifier) => tables.contact.get(rowId(identifier))?.leftOut ?? false;

  /** For example after the confirmation of a stranger ran out. */
  function forgetHellos() {
    for (const { id, own, rumor, message } of hellos.peek()) if (prospectOf(state, own, rumor.pubkey, message) === "nothing") tables._hello.remove(id);
  }

  function readHellos() {
    for (const hello of hellos.value) {
      const verdict = judge(hello);
      if ((verdict?.type === "contact" && !isLeftOut(verdict.identifier)) || (verdict?.type === "invited" && !verdict.isLate)) accept(hello, verdict);
      // Or the code would let the friend back in after a removal.
      if (verdict?.type === "friend") spendToken(hello);
      const friend = friends.value.find(({ peer }) => peer === hello.rumor.pubkey);
      if (!friend) continue;
      const { own, message, rumor } = hello;
      const next = message.type === "hello" ? receiveHello(friend, own, message, rumor.created_at) : receiveGrant(friend, own, message, rumor.created_at);
      if (next === friend) continue;
      save(next);
      if (friend.heardAt === null) onFriend();
    }
  }

  // Sending

  const myStep = computed(() => friendStep(friends.value.filter(isMutual).length));
  const sending = new Set<string>();
  /** When news goes to a friend who does not wait for it: a new circle, or how many friends I have. */
  let newsTimes: ReadonlyMap<string, number> = new Map();
  const spread = state.config.circleSpread ?? CIRCLE_SPREAD;
  let spreadTimer: ReturnType<typeof setTimeout> | undefined;

  /** Milliseconds until this message should go out. `times` collects what to remember in `newsTimes`. */
  function waitFor(friend: Friend, type: "hello" | "circle", current: Epoch, times: Map<string, number>): number {
    const isAwaited = type === "hello" ? !friend.helloSent : friend.sentEpochId === null || friend.lostCircle;
    if (isAwaited) return 0;
    const id = `${friend.peer} ${type === "hello" ? myStep.value : current.id}`;
    const at = newsTimes.get(id) ?? Date.now() + randomBelow(spread + 1);
    times.set(id, at);
    return Math.max(0, at - Date.now());
  }

  function nextTime(peer: Hex): number {
    const id = rowId(peer);
    const at = Math.max(unixNow(), (tables.friend.get(id)?.saidAt ?? 0) + 1);
    tables.friend.change(id, { saidAt: at });
    return at;
  }

  function messageFor(friend: Friend, type: "hello" | "circle"): FriendMessage | null {
    const current = epoch.value;
    if (type === "circle") {
      return current && circleGrant(secp, current, keys.epoch(current.id), { from: keys.discovery(friend.own).pk, to: friend.peer });
    }
    const own = attestations.value.filter(({ identifier }) => identifier === friend.own).map(({ attestation }) => attestation.event);
    // Without a valid confirmation the friend could not know who it is.
    if (friend.own !== "qr" && own.length === 0) return null;
    const hello = { type, relays: namedInbox.value, attestations: own, holds: friend.grant?.epoch.id ?? null };
    // Somebody who has not added me learns nothing about my friends.
    if (isMutual(friend)) return { ...hello, token: null, name: null, friendStep: myStep.value };
    const { token = null, name = null } = friend.invite ?? {};
    return { ...hello, token, name, friendStep: null };
  }

  /** The friend needs a hello with another token, so this one does not count. */
  const hasNewInvite = ({ helloSent, invite }: Friend, message: FriendMessage) =>
    message.type === "hello" && !helloSent && (invite?.token ?? null) !== message.token;

  const isOutdated = (message: FriendMessage) =>
    message.type === "circle" ? epoch.value?.id !== message.epoch.id : message.friendStep !== null && message.friendStep !== myStep.value;

  function friendNow(peer: Hex): Friend | undefined {
    const row = tables.friend.get(rowId(peer));
    return row && friendOf(row);
  }

  async function send(friend: Friend, type: "hello" | "circle") {
    const current = epoch.value;
    const message = messageFor(friend, type);
    if (!current || !message) return;
    const id = `${friend.peer} ${message.type === "circle" ? message.epoch.id : `${message.token} ${message.friendStep}`}`;
    if (sending.has(id)) return;
    sending.add(id);
    if (type === "circle") {
      tables.grantee.put(rowId(current.id, friend.peer), { epochId: current.id, peer: friend.peer });
      if (!(await state.requiredDatabase().saved())) {
        sending.delete(id);
        return void setTimeout(loop.wake, RETRY);
      }
    }
    const author = keys.discovery(friend.own);
    const wrap = () => friendWrap(secp, message, { author, to: friend.peer, now: nextTime(friend.peer) });
    const to = inboxRelaysFor(state.trusted(friend.relays), state.roles.value.inbox);
    /** Not to somebody I removed while it waited for its turn, and nothing that has changed since. */
    const isWanted = () => {
      const now = friendNow(friend.peer);
      return relays.maySend(author.pk) && now !== undefined && !now.removed && !hasNewInvite(now, message) && !isOutdated(message);
    };
    const isSent = await takenByOne(relays.publish(to, wrap, { lane: "discovery", isWanted }));
    sending.delete(id);
    const now = friendNow(friend.peer);
    if (isSent && now && !now.removed && !hasNewInvite(now, message)) save(markSent(now, type, current, message.type === "hello" ? message.friendStep : null));
    if (!isSent && relays.pool()) setTimeout(loop.wake, RETRY);
  }

  const loop = createLoop(async () => {
    if (!relays.pool()) return true;
    batch(readHellos);
    const current = epoch.value;
    if (!current || needsNewEpoch(friends.value, current, sentTo(current.id), myRelays.value)) newCircle();
    const latest = epoch.value;
    const answered = friends.value.filter(({ own }) => relays.maySend(keys.discovery(own).pk));
    const times = new Map<string, number>();
    const due = latest ? answered.flatMap((friend) => friendMessagesDue(friend, latest, myStep.value).map((type) => ({ friend, type, wait: waitFor(friend, type, latest, times) }))) : [];
    // Without what is no longer due. A step can come back, and then everybody needs a new time.
    newsTimes = times;
    for (const { friend, type, wait } of due) if (wait === 0) void send(friend, type);
    const waits = due.map(({ wait }) => wait).filter((wait) => wait > 0);
    clearTimeout(spreadTimer);
    if (waits.length > 0) spreadTimer = setTimeout(loop.wake, Math.min(...waits));
    return true;
  });

  function newCircle() {
    const { id, time, relays: named } = startEpoch(state.epochs.value, myRelays.value, unixNow());
    tables.epoch.put(rowId(id), { epochId: id, time, relays: named });
  }

  return {
    questions,
    newCircle,
    /** Watches everything a decision depends on. */
    start() {
      batch(forgetHellos);
      return effect(() => {
        void [hellos.value, context.value, epoch.value, myRelays.value, attestations.value, tables.grantee.rows(), relays.maySend()];
        loop.wake();
      });
    },
    answer(questionId: string, yes: boolean) {
      const found = pending.value.find(({ hello: { id } }) => id === questionId);
      if (!found) return;
      const { hello, verdict } = found;
      batch(() => {
        if (yes) accept(hello, verdict);
        else tables.refusal.put(rowId(hello.rumor.pubkey), { peer: hello.rumor.pubkey });
      });
    },
    /** From a QR code. */
    add(invite: { readonly peer: Hex; readonly relays: readonly string[]; readonly token: Hex }, names: { readonly nickname: string; readonly myName: string }) {
      const { peer, token } = invite;
      save(newFriend({ peer, own: "qr", relays: invite.relays, identifier: null, verifiedAt: null, invite: { token, name: names.myName } }), names.nickname);
    },
    /** From a discovery event. `own` is my key that this person can recognise. */
    addFound(found: { readonly peer: Hex; readonly relays: readonly string[]; readonly identifier: Identifier; readonly verifiedAt: number }, own: Identifier) {
      if (!isLeftOut(found.identifier)) save(newFriend({ ...found, own }));
    },
    /** The new circle that follows goes to everyone else. */
    remove({ peer, identifier }: Friend) {
      batch(() => {
        tables.friend.change(rowId(peer), { removed: true });
        leaveOut(identifier);
      });
    },
    /** With all keys this person ever had. */
    setBlocked({ peer, identifier }: Pick<Friend, "peer" | "identifier">, blocked: boolean) {
      batch(() => {
        for (const friend of friends.value) {
          const isSame = friend.peer === peer || (identifier !== null && friend.identifier === identifier);
          if (isSame) tables.friend.change(rowId(friend.peer), { blocked, removed: true });
        }
        if (blocked) leaveOut(identifier);
      });
    },
    /** The user added this identifier again. */
    addContact(identifier: Identifier, name: string) {
      const id = rowId(identifier);
      tables.contact.put(id, { identifier, name: tables.contact.get(id)?.name || name, leftOut: false });
      const [last] = sorted(friends.value.filter((friend) => friend.identifier === identifier), (a, b) => (b.verifiedAt ?? 0) - (a.verifiedAt ?? 0));
      if (last?.removed && !last.blocked) save(newFriend(last));
    },
    /** This friend may have removed me and shows me a new code. A hello with it is all they need to have me back. */
    greetAgain(peer: Hex, token: Hex) {
      const row = tables.friend.get(rowId(peer));
      if (!row || row.invite?.token === token) return;
      tables.friend.change(rowId(peer), { invite: { token, name: row.invite?.name ?? state.settings.shared.get("name") ?? "" }, helloSent: false });
    },
    context,
    stop() {
      loop.stop();
      clearTimeout(spreadTimer);
      newsTimes = new Map();
    },
  };
}
export type Friends = ReturnType<typeof createFriends>;
