import { batch, computed, effect, signal } from "@preact/signals-core";
import { bytesToHex, DAY, evoluOwnerBytes, forgetKeys, hexToBytes, HOUR, isMutual, newRoot, recoveryKeyToRoot, unixNow, type MediaFile } from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import type { Blocked } from "@/model/app";
import { done, fail } from "@/model/outcome";
import type { RestoreStep, Session as Stage } from "@/model/session";
import { photoIn } from "./chats";
import { isMine } from "./chatsState";
import { clean, readRefusedOffers } from "./cleaning";
import { forgetSigner } from "./nostr";
import type { Parts } from "./parts";
import { inLastDay } from "./posting";
import { until } from "./reactive";
import { clearTables, loadTables } from "./storage/tables";

const ROOT = "vextr.root";
const SYNC_TIMEOUT = 20_000;
const PROLONG_EVERY = 7 * DAY;
/** For a whole run in the background, and for reading in it. */
const BACKGROUND_TIME = 60_000;
const READ_TIMEOUT = 25_000;
/** Without anything to do for this long, everything is done. */
const QUIET = 2000;
const END_TIMEOUT = 10_000;

/** Opens an account, and starts sending only when this device knows enough about it. */
export function createSession(parts: Parts, startViews: () => () => void) {
  const { device, state, intake, relays, friends, discovery, directories, posting, photos, nostr, reveal, chats, prices, wakes } = parts;
  const { config, tables, settings, database, minute } = state;
  const stage = signal<Stage>({ state: "opening" });
  const blocked = signal<Blocked | null>(null);
  let stops: (() => void)[] = [];
  /** Ends a search that is still waiting when the user goes back. */
  let searches = 0;
  /** Opening and removing an account take turns, however fast somebody taps. */
  let turn: Promise<unknown> = Promise.resolve();

  function inTurn(work: () => Promise<void>): Promise<void> {
    const result = turn.then(work).catch((error: unknown) => block(isTooOld(error) ? "app too old" : "storage failed"));
    turn = result;
    return result;
  }

  const setStep = (step: RestoreStep) => {
    stage.value = { state: "restoring", step };
  };
  const syncRelays = computed(() => settings.shared.get("syncRelays") ?? config.syncRelays);

  // Opening

  async function begin(takeOver: boolean) {
    const isFree = await device.claim({ takeOver, onLost: () => void lose() });
    if (!isFree) return block("other tab");
    batch(() => {
      blocked.value = null;
      stage.value = { state: "opening" };
    });
    try {
      const root = await device.secrets.read(ROOT);
      if (!root) {
        wakes.forget();
        return void (stage.value = { state: "none" });
      }
      await open(hexToBytes(root));
      if (settings.local.get("mayBeSent")) run();
      else await search();
    } catch (error) {
      block(isTooOld(error) ? "app too old" : "storage failed");
    }
  }

  const block = (reason: Blocked) => {
    blocked.value = reason;
  };

  async function lose() {
    block("other tab");
    halt();
    await database.peek()?.close();
    forget();
  }

  async function open(root: Uint8Array) {
    const opened = await device.openDatabase(evoluOwnerBytes(root));
    state.root.value = root;
    database.value = opened;
    await loadTables(tables, opened);
  }

  /** From here on messages go out. */
  function run() {
    minute.value = unixNow();
    clean(state);
    readRefusedOffers(state);
    relays.open();
    const timer = setInterval(() => {
      minute.value = unixNow();
    }, 60_000);
    const renewal = setInterval(() => void renew(), HOUR * 1000);
    stops = [
      effect(() => database.value?.useSyncRelays(syncRelays.value)),
      friends.start(),
      discovery.start(),
      directories.start(),
      posting.start(),
      photos.start(),
      reveal.start(),
      chats.start(),
      prices.start(),
      wakes.start(),
      startViews(),
      () => clearInterval(timer),
      () => clearInterval(renewal),
    ];
    directories.refresh();
    void renew();
    void nostr.start();
    void parts.notices.readAccess();
    stage.value = { state: "ready" };
  }

  const isSynced = (addresses: readonly string[]) => {
    // A relay is missing from the list until it has connected.
    const synced = (database.value?.syncRelays.value ?? []).flatMap(({ address, state: relay }) => (relay === "synced" ? [withoutSlash(address)] : []));
    return addresses.length > 0 && addresses.every((address) => synced.includes(withoutSlash(address)));
  };

  /** After what my other devices did, or an offer that one of them ended would come back. */
  async function learnFromOthers(timeout: number) {
    const opened = state.requiredDatabase();
    await until(() => isSynced(syncRelays.value), timeout);
    await opened.catchUp();
    return database.peek() === opened && stage.peek().state === "ready";
  }

  /**
   * What would run out, only while the user is here. Otherwise the offers of somebody who left would never end, and
   * whoever wakes a phone could see which offer it renews.
   */
  async function renew() {
    if (!(await learnFromOthers(SYNC_TIMEOUT)) || !device.isActive()) return;
    directories.renew();
    posting.renew();
    await photos.prolong(oldPictures());
  }

  /** Once a week. Also those of paused offers, which may come back after months. */
  function oldPictures(): readonly MediaFile[] {
    if ((settings.local.get("prolongedAt") ?? 0) > unixNow() - PROLONG_EVERY) return [];
    settings.local.set("prolongedAt", unixNow());
    return [...parts.offers.mine.peek().values()].flatMap(({ offer }) => (offer.status === "ended" ? [] : offer.images));
  }

  function halt() {
    searches++;
    for (const stop of stops) stop();
    stops = [];
    for (const part of [posting, chats, reveal, nostr, friends, discovery, directories, photos, prices, wakes]) part.stop();
    intake.flush();
    relays.close();
    intake.forget();
  }

  function forget() {
    batch(() => {
      database.value = null;
      clearTables(tables);
      state.keys.forget();
      state.root.value = null;
    });
    forgetKeys(secp);
  }

  // Restoring

  /** Asks all sync servers for the account. One of them may have older data than another. */
  async function search() {
    const current = ++searches;
    setStep({ type: "searching" });
    const addresses = syncRelays.value;
    const opened = state.requiredDatabase();
    opened.useSyncRelays(addresses);
    const hasAll = await until(() => isSynced(addresses), SYNC_TIMEOUT);
    await opened.catchUp();
    if (current !== searches || stage.peek().state !== "restoring") return;
    // The account may name other servers than this device started with.
    if (syncRelays.value.join() !== addresses.join()) return search();
    const hasData = tables.epoch.rows().size > 0;
    if (hasAll && hasData) return setStep({ type: "found", ...counts() });
    const hasAnswer = opened.syncRelays.peek().some(({ state: relay }) => relay === "synced");
    if (!hasAnswer) return setStep({ type: "unreachable" });
    setStep({ type: hasData ? "review contacts" : "nothing yet" });
  }

  const counts = () => ({
    friends: state.friends.peek().filter((friend) => !friend.removed && isMutual(friend)).length,
    offers: [...parts.offers.mine.peek().values()].filter(({ offer }) => offer.status !== "ended" && offer.expiresAt > unixNow()).length,
    chats: tables.chat.rows().size,
  });

  // Leaving

  /** Readers stop seeing my offers once a relay has the end of each. */
  async function endOffers(): Promise<boolean> {
    const all = [...parts.offers.mine.peek().values()].filter(({ offer }) => offer.status !== "ended");
    for (const { offer } of all) posting.revise(offer.id, { status: "ended" }, inLastDay());
    const active = all.filter(({ offer }) => offer.expiresAt > unixNow());
    const isEnded = () => active.every(({ offer }) => {
      const own = parts.offers.mine.value.get(offer.id);
      return !own || posting.progressOf(own).sent > 0;
    });
    return until(isEnded, END_TIMEOUT);
  }

  const sentPictures = () =>
    [...parts.chatsState.chats.peek().values()].flatMap((chat) =>
      chat.messages.flatMap(({ message }) => (isMine(chat, message) ? (photoIn(message) ?? []) : [])),
    );

  /** Other devices of this account do not announce me again, because the identifiers are given up for all of them. */
  async function removeAccount() {
    batch(() => {
      wakes.choose(null);
      for (const { id } of state.identities.peek()) tables.identity.change(id, { removed: true });
      photos.discard([...tables._picture.rows().values()].flatMap(({ id, file }) => (tables._discarded.get(id) ? [] : [file])));
      photos.discard(sentPictures());
    });
    await until(() => discovery.isWithdrawn.value && photos.isDiscarded.value && wakes.isEnded.value, END_TIMEOUT);
    await leave();
  }

  function leave(): Promise<void> {
    stage.value = { state: "none" };
    halt();
    return inTurn(async () => {
      // First, so that a restart in between finds no account instead of an empty one.
      await Promise.all([device.secrets.remove(ROOT), forgetSigner(device)]);
      await database.peek()?.destroy();
      forget();
      device.notifications.clear();
      wakes.forget();
    });
  }

  // The app comes and goes

  device.onActive((isActive) => {
    if (stage.peek().state !== "ready") return;
    if (isActive) {
      minute.value = unixNow();
      relays.resume();
      if (relays.isOffline.peek()) relays.reconnect();
      void parts.notices.readAccess();
      if (directories.isClockWrong.peek()) directories.refresh();
      void renew();
    } else if (device.sleepsInBackground) {
      posting.save();
      relays.pause();
    }
  });

  /** At most one at a time, or the first to end would close the connections of the other. */
  let check: Promise<void> | null = null;
  device.runInBackground(() => {
    wakes.look();
    check ??= checkInBackground().finally(() => {
      check = null;
    });
    return check;
  });

  /** Answers to friends and offers for them follow from what was read. */
  async function finishWork(end: number) {
    const isBusy = () => relays.isBusy.value || wakes.isBusy.value;
    do await until(() => !isBusy(), end - Date.now());
    while ((await until(isBusy, QUIET)) && Date.now() < end);
  }

  async function checkInBackground() {
    if (device.isActive()) return;
    const end = Date.now() + BACKGROUND_TIME;
    // The system may have started the app only for this.
    await until(() => stage.value.state !== "opening" || blocked.value !== null, BACKGROUND_TIME);
    if (stage.peek().state !== "ready" || blocked.peek()) return;
    await parts.notices.readAccess();
    minute.value = unixNow();
    // After a cold start it is reading already.
    if (relays.pool()?.isPaused()) {
      intake.expect();
      relays.resume();
    }
    await Promise.all([until(() => intake.isCaughtUp.value, READ_TIMEOUT), learnFromOthers(SYNC_TIMEOUT)]);
    await finishWork(end);
    posting.save();
    if (!device.isActive()) relays.pause();
    await database.peek()?.saved();
  }

  return {
    stage,
    blocked,
    start: () => begin(false),
    takeOver: () => begin(true),
    lookAround: () =>
      inTurn(async () => {
        if (stage.peek().state !== "none" || blocked.peek()) return;
        const root = newRoot();
        await open(root);
        friends.newCircle();
        settings.local.set("mayBeSent", true);
        if (!(await state.requiredDatabase().saved())) return block("storage failed");
        // Last, so a crash in between leaves no account instead of one that waits for a restore.
        await device.secrets.write(ROOT, bytesToHex(root));
        run();
      }),
    async restore(recoveryKey: string) {
      const root = recoveryKeyToRoot(recoveryKey);
      if (!root) return fail("invalid");
      if (stage.peek().state !== "none") return done;
      setStep({ type: "searching" });
      const current = ++searches;
      await inTurn(async () => {
        if (current !== searches) return;
        await open(root);
        // The user went back in the meantime, and leaving removes what was opened.
        if (current !== searches) return;
        await device.secrets.write(ROOT, bytesToHex(root));
        void search();
      });
      return done;
    },
    keepWaiting: () => void search(),
    startFresh() {
      searches++;
      setStep({ type: "review contacts" });
    },
    async finishRestore() {
      if (stage.peek().state !== "restoring") return;
      if (tables.epoch.rows().size === 0) friends.newCircle();
      settings.shared.set("isRecoveryKeySaved", true);
      settings.local.set("mayBeSent", true);
      run();
      if (tables.contact.rows().size > 0) directories.resumeLookup();
    },
    cancelRestore: leave,
    async deleteAccount(anyway: boolean) {
      const isEnded = await endOffers();
      if (!isEnded && !anyway) return fail("offers not ended");
      await removeAccount();
      return done;
    },
  };
}

export type Session = ReturnType<typeof createSession>;

const withoutSlash = (address: string) => address.replace(/\/$/, "");
const isTooOld = (error: unknown) => error instanceof Error && error.message === ("app too old" satisfies Blocked);
