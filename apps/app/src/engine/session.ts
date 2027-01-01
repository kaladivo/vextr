import { batch, computed, effect, signal } from "@preact/signals-core";
import { bytesToHex, DAY, evoluOwnerBytes, forgetKeys, hexToBytes, HOUR, isMutual, newRoot, recoveryKeyToRoot, unixNow, type MediaFile, type OwnOffer } from "@vextr/core";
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
import { clearTables, loadTables, rowId } from "./storage/tables";

const ROOT = "vextr.root";
const SYNC_TIMEOUT = 20_000;
/** How long one sync server that is away can hold up what the others already know. */
const SYNC_PATIENCE = 5000;
const PROLONG_EVERY = 7 * DAY;
/** For a whole run in the background, and for reading in it. */
const BACKGROUND_TIME = 60_000;
const READ_TIMEOUT = 25_000;
/** Without anything to do for this long, everything is done. */
const QUIET = 2000;
const END_TIMEOUT = 10_000;

/** Opens an account, and starts sending only when this device knows enough about it. */
export function createSession(parts: Parts, startViews: () => () => void) {
  const { device, state, intake, relays, friends, discovery, directories, posting, photos, reports, nostr, reveal, chats, prices, wakes } = parts;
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
      // Or what arrives at once would come without a notice.
      if (!device.isActive()) await parts.notices.readAccess();
      if (!settings.local.get("mayBeSent")) return await search();
      if (device.sleepsInBackground && !device.isActive()) {
        state.requiredDatabase().useSyncRelays(syncRelays.value);
        const visit = new Promise<void>((resolve) => device.onActive((isActive) => isActive && resolve()));
        await Promise.race([learnFromOthers(), visit]);
      }
      run();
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
    void parts.addressBook.readIfAllowedNow();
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
      reports.start(),
      reveal.start(),
      chats.start(),
      prices.start(),
      wakes.start(),
      startViews(),
      effect(() => {
        if (directories.isClockRight.value) void renew();
      }),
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
  async function learnFromOthers() {
    const opened = state.requiredDatabase();
    opened.syncAgain();
    const hasAll = await until(() => isSynced(syncRelays.value), SYNC_PATIENCE);
    if (!hasAll) await until(() => syncRelays.value.some((address) => isSynced([address])), SYNC_TIMEOUT - SYNC_PATIENCE);
    await opened.catchUp();
    return database.peek() === opened && stage.peek().state === "ready";
  }

  /**
   * What would run out, only while the user is here. Otherwise the offers of somebody who left would never end, and
   * whoever wakes a phone could see which offer it renews.
   */
  async function renew() {
    if (!device.isActive() || !(await learnFromOthers())) return;
    directories.renew();
    if (directories.isClockRight.peek()) posting.redate();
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
    for (const part of [posting, chats, reveal, nostr, friends, discovery, directories, photos, reports, prices, wakes]) part.stop();
    intake.flush();
    relays.close();
    intake.forget();
  }

  function forget() {
    batch(() => {
      database.value = null;
      parts.addressBook.pictures.value = null;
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

  /** An end that no relay took yet is still to be sent. */
  function isVisible(own: OwnOffer): boolean {
    const { sent, total } = posting.progressOf(own);
    return own.offer.status !== "ended" || (total > 0 && sent === 0);
  }

  /** Readers stop seeing my offers once a relay has the end of each. */
  async function endOffers(): Promise<boolean> {
    const all = [...parts.offers.mine.peek().values()].filter(isVisible);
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

  /** Or those I talk to would go on writing to nobody. */
  async function leaveChats(): Promise<void> {
    const talks = () => [...parts.chatsState.chats.value.values()].filter(({ state: { phase } }) => phase === "accepted" || phase === "left");
    batch(() => {
      for (const { id, state: { phase, request } } of talks()) if (phase === "accepted" && request) parts.chats.say(id, { type: "leave", re: request.id });
    });
    await until(() => relays.isOffline.value || talks().every((chat) => parts.chats.unsent(chat).length === 0), END_TIMEOUT);
  }

  /** Other devices of this account do not announce me again, because the identifiers are given up for all of them. */
  async function withdraw(): Promise<boolean> {
    const uploaded = [...tables._picture.rows().values()].map(({ file }) => file);
    const offered = [...parts.offers.mine.peek().values()].flatMap(({ offer }) => offer.images);
    batch(() => {
      for (const { id } of state.identities.peek()) tables.identity.change(id, { removed: true });
      photos.discard([...uploaded, ...offered, ...sentPictures()].filter(({ encryptedHash }) => !tables._discarded.get(rowId(encryptedHash))));
    });
    return until(() => discovery.isWithdrawn.value && photos.isDiscarded.value, END_TIMEOUT);
  }

  /** Everything that only this device has is sent, and on a sync server that a new device asks. */
  async function canComeBack(): Promise<boolean> {
    const isSent = () => photos.isUploaded.value && [...parts.chatsState.chats.value.values()].every((chat) => parts.chats.unsent(chat).length === 0);
    const opened = state.requiredDatabase();
    if (!(await until(isSent, END_TIMEOUT)) || !(await opened.saved())) return false;
    opened.syncAgain();
    await until(() => isSynced(syncRelays.value), SYNC_PATIENCE);
    return until(() => config.syncRelays.some((address) => isSynced([address])), END_TIMEOUT);
  }

  function endWakes(): Promise<boolean> {
    wakes.choose(null);
    return until(() => wakes.isEnded.value, END_TIMEOUT);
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
    if (isActive) void parts.addressBook.readIfAllowedNow();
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

  /** One after the other, or the first to end would close the connections of the next. */
  let check: Promise<void> = Promise.resolve();
  device.runInBackground((time = BACKGROUND_TIME) => {
    const end = Date.now() + time;
    check = check.catch(() => {}).then(() => checkInBackground(end));
    return check;
  });

  /** Reads what is there. Answers to friends and offers for them follow from it. */
  async function finishWork(end: number) {
    const mayRead = signal(true);
    const timer = setTimeout(() => {
      mayRead.value = false;
    }, READ_TIMEOUT);
    const isReading = () => mayRead.value && !intake.isCaughtUp.value;
    // Closed when the user opened the app in the meantime and left again.
    const isBusy = () => relays.isOpen.value && (isReading() || relays.isBusy.value || wakes.isBusy.value);
    do await until(() => !isBusy(), end - Date.now());
    while ((await until(isBusy, QUIET)) && Date.now() < end);
    clearTimeout(timer);
  }

  async function checkInBackground(end: number) {
    wakes.look();
    if (device.isActive()) return relays.resume();
    // The system may have started the app only for this.
    await until(() => stage.value.state !== "opening" || blocked.value !== null, end - Date.now());
    if (stage.peek().state !== "ready" || blocked.peek()) return;
    await parts.notices.readAccess();
    // Unless the system started the app for this.
    if (!relays.isOpen.peek() && !(await learnFromOthers())) return;
    minute.value = unixNow();
    relays.resume();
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
    /** From this device only. */
    async logOut(anyway: boolean) {
      if (!anyway && !(await canComeBack())) return fail("not synced");
      await endWakes();
      // Another tab may have taken over, and the account goes on there.
      if (database.peek()) await leave();
      return done;
    },
    async deleteAccount(anyway: boolean) {
      const isEnded = await endOffers();
      if (!isEnded && !anyway) return fail("offers not ended");
      await Promise.all([withdraw(), leaveChats()]);
      if (!discovery.isWithdrawn.peek() && !anyway) return fail("number not withdrawn");
      // Last, because until here the user can still keep the account.
      await endWakes();
      await leave();
      return done;
    },
    isOpen(recoveryKey: string): boolean {
      const [root, opened] = [recoveryKeyToRoot(recoveryKey), state.root.peek()];
      return root !== null && opened !== null && bytesToHex(root) === bytesToHex(opened);
    },
    /** Deletes the account also when it was never used on this device. False when a server did not answer. */
    async erase(): Promise<boolean> {
      if (stage.peek().state !== "ready") run();
      const isEnded = await endOffers();
      const [isWithdrawn, isAsleep] = await Promise.all([withdraw(), endWakes(), leaveChats()]);
      // Or another device of this account would go on with its offers.
      await state.requiredDatabase().saved();
      const isShared = await until(() => isSynced(syncRelays.value), END_TIMEOUT);
      await leave();
      return isEnded && isWithdrawn && isAsleep && isShared;
    },
  };
}

export type Session = ReturnType<typeof createSession>;

const withoutSlash = (address: string) => address.replace(/\/$/, "");
const isTooOld = (error: unknown) => error instanceof Error && error.message === ("app too old" satisfies Blocked);
