import {
  bodiesToFollow,
  chatState,
  chatWrap,
  newChatMessage,
  epochsToRead,
  checkRequest,
  circleFromSecret,
  circleGrant,
  contactSecret,
  createPool,
  currentEpoch,
  discoveryKey,
  doneKey,
  epochKeys,
  friendMessagesDue,
  friendWrap,
  inboxRelaysFor,
  jobWrap,
  judgeContact,
  judgeHello,
  KIND,
  markSent,
  mergeArrivals,
  needsNewEpoch,
  needsNewGeneration,
  networkFriends,
  newFriend,
  newFriendInvite,
  nobleSecp,
  offerKey,
  openWrap,
  parseAttestation,
  parseBody,
  parseChatMessage,
  parseDiscovery,
  parseFriendMessage,
  parseLink,
  parsePointer,
  planPosting,
  proveRequest,
  query,
  readersFor,
  receiveGrant,
  receiveHello,
  requestKey,
  resolveDiscoveries,
  startEpoch,
  storeBody,
  subscribeInbox,
  subscribeWraps,
  toAppLink,
  unixNow,
  visibleOffer,
  buildDiscovery,
  type Attestation,
  type ChatContent,
  type ChatMessage,
  type ChatPair,
  type ChatState,
  type OwnEpoch,
  type Friend,
  type FriendContext,
  type FriendMessage,
  type Hex,
  type KeyPair,
  type Network,
  type NostrEvent,
  type OfferVersion,
  type OwnOffer,
  type ReceivedOffer,
  type Recipient,
  type PublishResult,
  type Lane,
  type WrapSubscription,
  type OwnKey,
  type RelayRoles,
  type RequestRoute,
  type Rumor,
  type StoredOffer,
  type TelIdentifier,
  type Token,
  type WrapSource,
} from "../src/index";
import type { createDirectory } from "./directory";
import { required } from "./fixtures";
import { FAST, memoryCursor } from "./net/fixtures";

/** What an app keeps. Everything but `cursor` and `wraps` belongs to the account and syncs between its devices. */
export type Storage = ReturnType<typeof createStorage>;

export function createStorage(seed: number, number: TelIdentifier, contacts: TelIdentifier[]) {
  return {
    root: new Uint8Array(16).fill(seed),
    number,
    contacts,
    attestation: null as Attestation | null,
    epochs: [] as OwnEpoch[],
    /** Friends by epoch, written before the circle is sent. */
    circleSentTo: new Map<Hex, Set<Hex>>(),
    friends: new Map<Hex, Friend>(),
    blockedHashes: new Set<Hex>(),
    tokens: [] as Token[],
    /** Rumors by the key they came to. The state of offers and chats is computed from them. */
    rumors: new Map<Hex, Map<Hex, Rumor>>(),
    /** Friend messages that were already applied. */
    applied: new Set<Hex>(),
    offers: new Map<Hex, OwnOffer>(),
    /** Targets by generation, written before the pointer is sent. */
    sentTo: new Map<Hex, Recipient[]>(),
    done: new Map<string, number>(),
    /** Chats I started, by offer key, with the relays of the author. */
    requests: new Map<Hex, readonly string[]>(),
    /** My own messages. The same offer key talks to several people, so each one is stored with its chat. */
    said: new Map<Hex, { readonly pair: ChatPair; readonly message: ChatMessage }>(),
    /** Messages of mine that a relay took. */
    delivered: new Set<Hex>(),
    /** Per device. */
    cursor: memoryCursor(),
    wraps: new Set<Hex>(),
  };
}

export type World = {
  readonly directories: readonly ReturnType<typeof createDirectory>[];
  /** What the directories recommend. */
  readonly roles: RelayRoles;
};

export type SeenOffer = { readonly received: ReceivedOffer; readonly version: OfferVersion };
export type Person = ReturnType<typeof goOnline>;

const RETRY_MS = 100;
const MY_RELAYS = 2;

/** A small app on top of the library, without screens. It lives until `goOffline`; `store` survives. */
export function goOnline(store: Storage, { directories, roles }: World) {
  const { root } = store;
  const [attester] = directories.map((directory) => directory.attester);
  const trusted = [required(attester)];
  const pool = createPool({
    secp: nobleSecp,
    timing: FAST,
    isOwnRelay: (relay) => [...roles.inbox, ...roles.market].includes(relay),
    onError: (error) => errors.push(error),
  });
  const errors: unknown[] = [];
  /** The keys this app reads with, by public key. */
  const keys = new Map<Hex, KeyPair>();
  const myRelays = roles.market.slice(0, MY_RELAYS);
  const myInboxes = (["qr", store.number] as const).map((own) => ({ own, key: discoveryKey(nobleSecp, root, own) }));

  let online = true;
  let syncing = false;
  let again = false;
  let subscription: WrapSubscription | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;

  if (store.epochs.length === 0) store.epochs.push(startEpoch([], myRelays, unixNow()));
  /** What relays refused for good. Forgotten at the next start, because they may change their mind. */
  const refused = new Map<string, number>();

  const epoch = () => required(currentEpoch(store.epochs));
  const circleSentTo = (epochId: Hex) => store.circleSentTo.get(epochId) ?? new Set<Hex>();
  const friends = () => [...store.friends.values()];
  const setFriend = (friend: Friend) => void store.friends.set(friend.peer, friend);
  const rumorsTo = (key: Hex) => [...(store.rumors.get(key)?.values() ?? [])];
  const ownOffers = () => [...store.offers.values()];
  const keyOf = (offerId: Hex) => offerKey(nobleSecp, root, offerId);
  const posted = () => new Map([...store.done, ...refused]);

  function contactCircle(identifier: TelIdentifier) {
    const outputs = directories.map(({ attester: { domain }, circleOutput }) => ({
      domain,
      output: circleOutput(identifier),
    }));
    return circleFromSecret(nobleSecp, required(contactSecret(outputs)));
  }

  function network(): Network {
    return {
      own: epochsToRead(store.epochs, friends(), circleSentTo, unixNow()).map(({ id, relays }) => ({
        ...epochKeys(nobleSecp, root, id),
        relays,
      })),
      ownNumbers: [contactCircle(store.number)],
      contacts: store.contacts.map((identifier) => ({
        identifier,
        circle: contactCircle(identifier),
        excluded: false,
      })),
      friends: networkFriends(nobleSecp, friends()),
      clubs: [],
      marketRelays: roles.market,
    };
  }

  const publish = (relays: readonly string[], build: () => NostrEvent, lane: Lane, urgent = false) =>
    Promise.all(pool.publish(relays, build, { lane, urgent }));
  const wasTaken = (results: readonly PublishResult[]) => results.some(({ status }) => status === "accepted");

  // Reading

  function receive(wrap: NostrEvent) {
    const key = wrap.tags.flatMap(([name, value]) => (name === "p" ? (keys.get(value ?? "") ?? []) : []))[0];
    if (!key) return;
    const { rumor } = openWrap(nobleSecp, wrap, key, unixNow());
    store.wraps.add(wrap.id);
    if (!rumor) return;
    store.rumors.set(key.pk, (store.rumors.get(key.pk) ?? new Map<Hex, Rumor>()).set(rumor.id, rumor));
    void sync();
  }

  const handlers = { cursor: store.cursor, isKnown: (id: Hex) => store.wraps.has(id), onEvent: receive };

  function receivedOffers(): ReceivedOffer[] {
    const mine = new Set(ownOffers().map(({ offer }) => keyOf(offer.id).pk));
    const arrivals = readersFor(network()).flatMap((reader) =>
      rumorsTo(reader.circle.key.pk).flatMap((rumor) => parsePointer(nobleSecp, rumor, reader, unixNow()) ?? []),
    );
    return [...mergeArrivals(arrivals).values()].filter(({ offerPubkey }) => !mine.has(offerPubkey));
  }

  function storedOffer({ offerPubkey, bodies }: ReceivedOffer): StoredOffer | null {
    const events = bodies.flatMap(({ key: { pk } }) =>
      rumorsTo(pk).flatMap((rumor) => parseBody(rumor, offerPubkey, pk, unixNow()) ?? []),
    );
    return events.reduce<StoredOffer | null>(storeBody, null);
  }

  /** The most important keys first. Every relay I ever named is read for as long as somebody may use it. */
  function follow() {
    const named = (offer: Hex) =>
      [...store.said.values()].flatMap(({ pair, message }) =>
        pair.offer === offer && message.type === "request" ? message.relays : [],
      );
    const wanted: (Omit<WrapSource, "key"> & { key: KeyPair })[] = [
      ...[...store.requests.keys()].map((offer) => ({
        key: requestKey(nobleSecp, root, offer),
        relays: named(offer),
      })),
      ...ownOffers().map(({ offer, generations }) => ({
        key: keyOf(offer.id),
        relays: [...offer.relays, ...generations.flatMap(({ relays }) => relays)],
      })),
      ...readersFor(network()).map(({ circle, relays }) => ({ key: circle.key, relays })),
      ...receivedOffers().flatMap((received) => bodiesToFollow(storedOffer(received), received)),
    ];
    for (const { key } of wanted) keys.set(key.pk, key);
    const sources = wanted.map(({ key, relays }) => ({ key: key.pk, relays }));
    if (subscription) subscription.update(sources);
    else subscription = subscribeWraps(pool, sources, handlers);
  }

  // Friends

  const context = (): FriendContext => ({
    friends: friends(),
    contacts: new Map(store.contacts.map((contact) => [required(directories[0]).hashOf(contact), contact])),
    blockedHashes: store.blockedHashes,
    tokens: store.tokens,
  });

  function readInbox(own: OwnKey, rumor: Rumor) {
    const message = parseFriendMessage(nobleSecp, rumor, discoveryKey(nobleSecp, root, own));
    const from = rumor.pubkey;
    if (message?.type === "hello") {
      const attestations = message.attestations.flatMap(
        (event) => parseAttestation(nobleSecp, event, trusted, unixNow()) ?? [],
      );
      const verdict = judgeHello(from, own, message, attestations, context(), unixNow());
      const known = { peer: from, own, relays: message.relays };
      // A real app asks the user before it accepts a contact.
      if (verdict.type === "contact") setFriend(newFriend({ ...known, ...verdict }));
      if (verdict.type === "invited") {
        setFriend(newFriend({ ...known, identifier: null, verifiedAt: null }));
        store.tokens = store.tokens.map((token) => (token.token === message.token ? { ...token, usedBy: from } : token));
      }
    }
    const friend = store.friends.get(from);
    if (!friend || !message) return;
    const { created_at: sentAt } = rumor;
    setFriend(message.type === "hello" ? receiveHello(friend, own, message, sentAt) : receiveGrant(friend, own, message, sentAt));
  }

  function friendMessage(friend: Friend, type: "hello" | "circle"): FriendMessage {
    if (type === "circle") {
      const pair = { from: discoveryKey(nobleSecp, root, friend.own).pk, to: friend.peer };
      return circleGrant(nobleSecp, epoch(), epochKeys(nobleSecp, root, epoch().id), pair);
    }
    return {
      type,
      relays: roles.inbox,
      attestations: friend.own === "qr" ? [] : [required(store.attestation).event],
      token: friend.invite?.token ?? null,
      name: friend.invite?.name ?? null,
      holds: friend.grant?.epoch.id ?? null,
    };
  }

  async function sendToFriend(peer: Hex, type: "hello" | "circle") {
    const friend = required(store.friends.get(peer));
    const current = epoch();
    const author = discoveryKey(nobleSecp, root, friend.own);
    const message = friendMessage(friend, type);
    if (type === "circle") store.circleSentTo.set(current.id, circleSentTo(current.id).add(peer));
    const wrap = () => friendWrap(nobleSecp, message, { author, to: peer, now: unixNow() });
    const sent = wasTaken(await publish(inboxRelaysFor(friend.relays, roles.inbox), wrap, "discovery"));
    if (sent) setFriend(markSent(required(store.friends.get(peer)), type, current));
    return sent;
  }

  // Offers and everything that has to be sent

  async function post(): Promise<boolean> {
    const jobs = planPosting(ownOffers(), network(), posted(), unixNow());
    if (jobs.length === 0) return true;
    await Promise.all(
      jobs.flatMap((job) => {
        const { id } = job.generation;
        if (job.type === "pointer") store.sentTo.set(id, [...(store.sentTo.get(id) ?? []), job.target]);
        const results = pool.publish(job.relays, () => jobWrap(nobleSecp, root, job, unixNow()), { lane: "market" });
        return results.map(async (result) => {
          const { relay, status } = await result;
          if (status !== "failed") (status === "accepted" ? store.done : refused).set(doneKey(job, relay), unixNow());
        });
      }),
    );
    // What is left either failed or became due through what was sent.
    return planPosting(ownOffers(), network(), posted(), unixNow()).length === 0;
  }

  /** The user waits for these, so they go first. */
  async function sendChats(): Promise<boolean> {
    const waiting = [...store.said.values()].filter(({ message: { id } }) => !store.delivered.has(id));
    const sent = await Promise.all(waiting.map(({ pair, message }) => sendChat(pair, message)));
    return sent.every(Boolean);
  }

  async function sendChat(pair: ChatPair, message: ChatMessage): Promise<boolean> {
    const { me, request } = chat(pair);
    const relays = required(me.pk === pair.offer ? request?.relays : store.requests.get(pair.offer));
    const wrap = () => chatWrap(nobleSecp, message, me, pair, unixNow());
    const sent = wasTaken(await publish(relays, wrap, "market", true));
    if (sent) store.delivered.add(message.id);
    return sent;
  }

  /** One round: read, decide, send. False when something could not be sent. */
  async function round(): Promise<boolean> {
    for (const { own, key } of myInboxes) {
      for (const rumor of rumorsTo(key.pk)) {
        if (!store.applied.has(rumor.id)) readInbox(own, rumor);
        store.applied.add(rumor.id);
      }
    }
    if (needsNewEpoch(friends(), epoch(), circleSentTo(epoch().id), myRelays)) {
      store.epochs.push(startEpoch(store.epochs, myRelays, unixNow()));
    }
    for (const [id, own] of store.offers) {
      const sent = store.sentTo.get(currentEpoch(own.generations)?.id ?? "") ?? [];
      if (!needsNewGeneration(own, network(), myRelays, sent, store.done)) continue;
      const next = startEpoch(own.generations, myRelays, unixNow());
      store.offers.set(id, { ...own, generations: [...own.generations, next] });
    }
    follow();
    const due = friends().flatMap((friend) => friendMessagesDue(friend, epoch()).map((type) => ({ friend, type })));
    const told = await Promise.all(due.map(({ friend, type }) => sendToFriend(friend.peer, type)));
    const chatsSent = await sendChats();
    return (await post()) && chatsSent && told.every(Boolean);
  }

  /** Never two rounds at once, or both would send the same. */
  async function sync() {
    again = true;
    if (syncing) return;
    syncing = true;
    let complete = true;
    // oxlint-disable-next-line no-unmodified-loop-condition -- goOffline changes it
    while (again && online) {
      again = false;
      complete = await round();
    }
    syncing = false;
    clearTimeout(retry);
    if (!complete && online) retry = setTimeout(sync, RETRY_MS);
  }

  for (const { key } of myInboxes) {
    keys.set(key.pk, key);
    subscribeInbox(pool, key, roles.inbox, handlers);
  }
  void sync();

  // Chats

  function chat(pair: ChatPair): ChatState & { say(content: ChatContent): Promise<Hex>; readonly me: KeyPair } {
    const offer = ownOffers().find(({ offer: { id } }) => keyOf(id).pk === pair.offer)?.offer;
    const me = offer ? keyOf(offer.id) : requestKey(nobleSecp, root, pair.offer);
    const messages = () => [
      ...rumorsTo(me.pk).flatMap((rumor) => parseChatMessage(rumor, pair) ?? []),
      ...[...store.said.values()].flatMap((said) =>
        said.pair.offer === pair.offer && said.pair.request === pair.request ? [said.message] : [],
      ),
    ];
    const state = chatState(messages(), pair, me.pk);
    return {
      ...state,
      me,
      async say(content) {
        const message = newChatMessage(content, { me: me.pk, pair, known: messages(), now: unixNow() });
        store.said.set(message.id, { pair, message });
        // The next round tries again when this fails.
        if (!(await sendChat(pair, message))) void sync();
        return message.id;
      },
    };
  }

  return {
    store,
    network,
    chat,
    errors,
    keys: () => [...keys.values()],
    offerPubkey: (id: Hex) => keyOf(id).pk,
    discoveryPubkeys: myInboxes.map(({ key }) => key.pk),
    friends: () => networkFriends(nobleSecp, friends()),
    /** Jobs that some relay has not taken yet. */
    pending: () => planPosting(ownOffers(), network(), posted(), unixNow()).length,
    goOffline() {
      online = false;
      clearTimeout(retry);
      pool.close();
    },

    showQr(name: string): string {
      const { invite, token } = newFriendInvite(required(myInboxes[0]).key.pk, name, roles.inbox, unixNow());
      store.tokens = [...store.tokens, token];
      return toAppLink(invite);
    },
    async scanQr(link: string, name: string) {
      const invite = parseLink(link);
      if (invite?.type !== "friend" || invite.expiresAt <= unixNow()) throw new Error("link");
      const { pubkey: peer, relays, token } = invite;
      setFriend(newFriend({ peer, own: "qr", relays, identifier: null, verifiedAt: null, invite: { token, name } }));
      await sync();
    },
    /** Confirms my number, so that people who saved it can find me. */
    async verifyNumber() {
      const { key } = required(myInboxes[1]);
      const attestation = required(directories[0]).attest(key.pk, store.number, unixNow());
      store.attestation = attestation;
      const event = () => buildDiscovery(nobleSecp, key, attestation, roles.inbox, unixNow());
      await publish(roles.inbox, event, { inbox: key });
    },
    /** Downloads every discovery event and compares the hashes here. Says hello to all contacts found. */
    async findContacts(): Promise<number> {
      const { events } = await query(pool, {
        lane: "discovery",
        relays: roles.inbox,
        filter: { kinds: [KIND.discovery] },
      });
      const found = resolveDiscoveries(
        events.flatMap((event) => parseDiscovery(nobleSecp, event, trusted, unixNow()) ?? []),
      );
      const added = [...found.values()].flatMap(({ attestation, relays, pubkey }) => {
        const verdict = judgeContact(attestation, context());
        return verdict.type === "contact" ? [newFriend({ ...verdict, peer: pubkey, own: store.number, relays })] : [];
      });
      added.forEach(setFriend);
      await sync();
      return added.length;
    },
    saveContact(identifier: TelIdentifier) {
      store.contacts = [...store.contacts, identifier];
      return sync();
    },
    removeFriend(peer: Hex) {
      const friend = required(store.friends.get(peer));
      setFriend({ ...friend, removed: true });
      if (friend.identifier) store.blockedHashes.add(required(directories[0]).hashOf(friend.identifier));
      return sync();
    },

    saveOffer(offer: OwnOffer["offer"], audience: OwnOffer["audience"]) {
      store.offers.set(offer.id, { offer, audience, generations: store.offers.get(offer.id)?.generations ?? [] });
      return sync();
    },
    browse(): SeenOffer[] {
      return receivedOffers().flatMap((received) => {
        const stored = storedOffer(received);
        const version = stored && visibleOffer(stored, received, unixNow());
        return version ? [{ received, version }] : [];
      });
    },
    async ask({ received, version }: SeenOffer, text: string): Promise<ChatPair> {
      const { offerPubkey } = received;
      const { pk } = requestKey(nobleSecp, root, offerPubkey);
      store.requests.set(offerPubkey, version.offer.relays);
      const pair = { offer: offerPubkey, request: pk };
      const proof = required(proveRequest(received, pk));
      const sending = chat(pair).say({ type: "request", text, relays: myRelays, proof });
      follow(); // The request is stored by now and names the relays.
      await sending;
      return pair;
    },
    /** People who asked about one of my offers, and how they are connected to me. */
    requestsFor(offerId: Hex): { readonly pair: ChatPair; readonly route: RequestRoute }[] {
      const own = required(store.offers.get(offerId));
      const { pk } = keyOf(offerId);
      return [...new Set(rumorsTo(pk).map(({ pubkey }) => pubkey))].flatMap((pubkey) => {
        const pair = { offer: pk, request: pubkey };
        const { request } = chat(pair);
        const route = request && checkRequest(nobleSecp, root, request.proof, pubkey, own, network());
        return route ? [{ pair, route }] : [];
      });
    },
  };
}
