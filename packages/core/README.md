# @vextr/core

The Vextr protocol: keys, friends, offers, chats, and the relay connections that carry them. Plain functions and types,
no storage and no UI. The same code runs on iOS, Android and web.

The rules come from [PROTOCOL.md](../../docs/PROTOCOL.md). `test/person.ts` is a complete small app on top of this library, and
`test/story.test.ts` drives four of them over local relays. Read those two when something here is too short.

## How it works together

1. Everything private is a **wrap**: an encrypted event addressed to one key. The app subscribes to the keys it reads.
2. `openWrap` turns a wrap into a **rumor**, a message with a proven author. Store the rumor.
3. A parser turns the rumor into a typed value: `parseFriendMessage`, `parsePointer`, `parseBody` or `parseChatMessage`.
4. Pure functions compute the state from stored values: `chatState`, `mergeArrivals`, `visibleOffer`.
5. Other pure functions say what is still to be sent: `friendMessagesDue`, `planPosting`. Run them again after every
   change. That is how a crash, a second device and a dead relay are all handled.

An offer has two parts. The **body** is the text, stored once. A **pointer** goes to every friend, contact or club and
carries the key of the body. An edit replaces the body only.

## Conventions

- **`secp`** is the first argument wherever a curve is involved. Use `nobleSecp`, or an object of the same type over a
  native module. On phones noble takes 100 ms or more per wrap.
- **`now`** is Unix seconds and always an argument. Pass `unixNow()`.
- **Values from others never throw.** Parsers return `null`. `openWrap` returns `{ rumor, error }`, where the error is
  a name for logs.
- **`Invalid` is thrown** when the app builds a message that every receiver would drop, such as a text that is too long.
  Check input first: `isValidOffer`, `OFFER_LIMITS`, `MAX_TEXT`, `MAX_NAME`, `MAX_FILE_BYTES`.
- **The network does not reject.** `publish` returns `accepted`, `rejected` or `failed`. `failed` is worth another try.
- **Signers reject** with `SignerError` and a `code`.

## Main types

| Type | What it is |
|---|---|
| `Friend` | One friendship, from the first hello to the removal |
| `OwnEpoch` | One generation of my friend circle and mailbox, with its relays. A new one starts when a friend is removed or all my relays changed |
| `Network` | Everyone I can reach. Built from storage, the input of the next three |
| `Audience` → `Target` | Who should see an offer (friends, friends of friends or neither, plus clubs) → the keys its pointers go to. A stored `Recipient` is the part to remember |
| `Reader`, `Route` | A key I read offers with → what to say about how an offer reached me |
| `Offer` | What the user wrote. `newOffer` creates it, `reviseOffer` makes the next version |
| `OwnOffer` | My offer with its audience and all its body keys (`Generation`, each with its relays) |
| `Arrival` → `ReceivedOffer` | One valid pointer → one offer with all the ways it reached me |
| `StoredOffer` | The winning version of somebody's offer |
| `ChatPair`, `ChatState` | The two keys of a chat → phase, trade, reveal and timeline |
| `Pool` | All relay connections |

## What the app must store

Synced between the user's devices:

| What | Why |
|---|---|
| Root, 16 bytes, in secure storage | Every key comes from it. The 12 words are the same 16 bytes |
| Identifiers (phone, npub) and their attestations | Sent in a hello |
| Directory outputs per saved number | Each lookup costs quota |
| Saved contacts with `excluded` | Who posts go to |
| `OwnEpoch[]`, `Friend[]` | Friendships |
| Peers per epoch id | Who may hold my circle. Write it **before** sending a circle |
| `Token[]`, for a month | A QR code may be read late |
| Hashes of removed people | A new key must not bring them back |
| `OwnOffer[]`, each `Offer` in **one** column | My offers. Merged field by field, two edits would become a third one |
| `Recipient[]` per generation id | Decides when a new body key is needed. Write it **before** sending |
| `doneKey(job, relay)` → time | What was already posted |
| Rumors by receiving key | Offers and chats are computed from them |
| My own `ChatMessage`s with their `ChatPair`, and which a relay took | Sent again until one relay takes them |
| `myRelays` | Devices with different relays would replace each other's body keys |
| Chats I started: offer key → the author's relays | Where to send |
| Club secrets with name and relays | Membership |

On each device: the `SyncCursor` (a `SyncPosition` per relay and key), the ids of wraps already handled, `RelayProbe` results, and a `Nip46Session` in secure
storage.

## Start

```ts
const pool = createPool({
  secp,
  limitsOf: (relay) => probes.get(relay)?.limits, // probe the recommended relays too
  isOwnRelay: (relay) => myRelays.includes(relay) || recommended.includes(relay),
});

const handlers: WrapHandlers = {
  cursor,
  isKnown: (id) => handledWraps.has(id),
  onEvent(wrap) {
    const key = myKeys.get(wrap.tags.find(([name]) => name === "p")?.[1] ?? "");
    if (!key) return;
    const { rumor } = openWrap(secp, wrap, key, unixNow());
    if (rumor) storeRumor(key.pk, rumor); // The id is unique, so a second copy changes nothing.
    handledWraps.add(wrap.id);
  },
};

// One call per discovery key.
subscribeInbox(pool, discoveryKey(secp, root, "qr"), roles.inbox, handlers);

// One call for everything else, the most important first: a relay may not take all keys.
const sources = (): WrapSource[] => [
  ...startedChats.map(({ offerPubkey, relays }) => ({ key: requestKey(secp, root, offerPubkey).pk, relays })),
  ...ownOffers.map(({ offer, relays }) => ({ key: offerKey(secp, root, offer.id).pk, relays })),
  ...readersFor(network).map(({ circle, relays }) => ({ key: circle.key.pk, relays })),
  ...received.flatMap((offer) => bodiesToFollow(storedOf(offer), offer).map(({ key, relays }) => ({ key: key.pk, relays }))),
];
const wraps = subscribeWraps(pool, sources(), handlers);
wraps.update(sources()); // After every change of the keys. One key more is one small request.
```

- Open and store inside `onEvent`. The next page is asked for only after that, so a relay cannot send faster than the
  device can decrypt.
- **Throw when a wrap cannot be stored.** It comes again. Write the cursor through the same queue as the rumors, so it
  never gets to the disk before the wraps it covers.
- **Read every relay you ever named** in an epoch, an offer or a request, until its last use is over. Others keep writing
  there after you moved.
- Collect changes for a few seconds before `update`, for example while old pointers are loading.
- `onProblem` with `"too many keys for this relay"` means that the last keys of the list are not read.
- Call `pool.pause()` in the background and `pool.resume()` in the foreground.
- On logout call `pool.close()` and `forgetKeys(secp)`.
- **After a restore, send nothing** until Evolu has finished a full sync, or the user has reviewed the contacts.
  Otherwise an old hello from a removed person lets them back in.

### Building the `Network`

```ts
const network: Network = {
  // Older epochs stay readable for a month, unless a removed friend holds them.
  own: epochsToRead(epochs, friends, sentTo, now).map(({ id, relays }) => ({ ...epochKeys(secp, root, id), relays })),
  ownNumbers,
  contacts, // circleFromSecret(secp, contactSecret(outputs))
  friends: networkFriends(secp, friends),
  clubs, // circleFromSecret(secp, invite.secret)
  marketRelays: roles.market,
};
```

It must be complete before anything is posted, because a missing circle looks like a removed person.

## Account

```ts
const fresh = newRoot();
const words = rootToPhrase(fresh);
const restored = phraseToRoot(words); // null for wrong words
const nostr = await nostrKeyFromRoot(secp, fresh); // slow, keep the result
```

A nostr identity held elsewhere is a `Signer`: `createLocalSigner` (imported nsec), `connectExtension` (browser),
`parseBunkerUri` with `connectBunker`, or `startNostrConnect` (QR code), and `resumeNip46` after a restart.

## Friends

```ts
// My QR code
const { invite, token } = newFriendInvite(discoveryKey(secp, root, "qr").pk, nickname, roles.inbox, now);
const link = toAppLink(invite); // toWebLink(invite, "https://…") works without the app

// Scanned
const scanned = parseLink(link);
if (scanned?.type === "friend" && scanned.expiresAt > now) {
  const { pubkey: peer, relays, token } = scanned;
  const invite = { token, name: nickname };
  saveFriend(newFriend({ peer, own: "qr", relays, identifier: null, verifiedAt: null, invite }));
}

// Contacts: download the discovery events and compare the hashes on the device
const { events } = await query(pool, { lane: "discovery", relays: roles.inbox, filter: { kinds: [KIND.discovery] } });
const found = resolveDiscoveries(events.flatMap((event) => parseDiscovery(secp, event, directories, now) ?? []));
for (const { attestation } of found.values()) {
  const verdict = judgeContact(attestation, context); // "contact": add, "new key": ask the user, others: skip
}
```

To be found, publish `buildDiscovery(...)` on the lane `{ inbox: key }` of the same key, never on `discovery`: there the
relay would learn who sends the friend messages.

Read each inbox with `parseFriendMessage(secp, rumor, inboxKey)`. A received hello goes through `judgeHello`, then
`receiveHello`. A received circle goes through `receiveGrant`. All three take the name of the inbox (`"qr"` or my
identifier), because a friendship belongs to one of my keys. Do not react in any way to `ignore`. When `invited` has
`isLate`, ask the user first.

Then, after every change:

```ts
if (needsNewEpoch(friends, epoch, sentTo(epoch.id), myRelays)) saveEpoch(startEpoch(epochs, myRelays, now));

async function send(friend: Friend, type: "hello" | "circle") {
  const author = discoveryKey(secp, root, friend.own);
  const pair = { from: author.pk, to: friend.peer };
  const message: FriendMessage =
    type === "circle" ? circleGrant(secp, epoch, epochKeys(secp, root, epoch.id), pair) : helloTo(friend);
  if (type === "circle") recordSentTo(epoch.id, friend.peer); // before sending
  const relays = inboxRelaysFor(friend.relays, roles.inbox);
  const wrap = () => friendWrap(secp, message, { author, to: friend.peer, now: unixNow() });
  const results = await Promise.all(pool.publish(relays, wrap, { lane: "discovery" }));
  if (results.some(({ status }) => status === "accepted")) saveFriend(markSent(friend, type, epoch));
}
await Promise.all(friends.flatMap((friend) => friendMessagesDue(friend, epoch).map((type) => send(friend, type))));
```

`helloTo` puts `friend.invite` (token and name) into every hello, also into repeated ones.

Pass `publish` a **function** for every wrap. It runs when the event is really sent, which can be hours later. A wrap
with an old date would be missed by receivers that are online.

**To remove a friend**, set `removed: true`, store the hashes, and run the same steps. `needsNewEpoch` says so when this
friend may hold the current circle. Then post again: offers that reached this friend get a new body key.

**A club** is a link: `toAppLink({ type: "club", secret: newClubSecret(), name, relays })`. Anyone who has it is a member.

## Offers

```ts
const offer = newOffer(draft, now); // reviseOffer(offer, { title }, now), or { status: "paused" }, or { status: "ended" }
if (!isValidOffer(offer)) return;
```

- The price of an item or service is `amount`, `range`, `free` or `ask` ("make me an offer"). Bitcoin offers have `terms`.
- Up to 3 areas, each with a distance in kilometres, up to 5 photos, and `payments` from `PAYMENTS`.
- A **paused** offer disappears for its readers and comes back with `reviseOffer(offer, { status: "active" }, now)`, also
  after months. It is not renewed, and nobody new gets it meanwhile.

Posting is the same call for a new offer, an edit, a renewal, a pause, an end, a new friend and a removed one:

```ts
for (const own of ownOffers) {
  const sent = recipientsOf(currentEpoch(own.generations)?.id);
  if (!needsNewGeneration(own, network, myRelays, sent, done)) continue;
  saveOffer({ ...own, generations: [...own.generations, startEpoch(own.generations, myRelays, now)] });
}
const results = planPosting(ownOffers, network, done, now).flatMap((job) => {
  if (job.type === "pointer") recordRecipient(job.generation.id, job.target); // before sending
  return pool.publish(job.relays, () => jobWrap(secp, root, job, unixNow()), { lane: "market" }).map(async (result) => {
    const { relay, status } = await result;
    if (status === "accepted") markDone(doneKey(job, relay), unixNow());
  });
});
await Promise.all(results);
```

- Hand all jobs to the pool at once. It sends at most five events per second to one relay, and one dead relay does not
  hold up the others.
- Never run two rounds at once, or both send the same. Run again until nothing is due, because the end of an old body key
  (`replaced`) waits for the new pointers. Retry `failed` ones after a pause.
- Keep `rejected` ones out of `done`, but do not try them again before the next start of the app.
- Renew an offer when `isRenewalDue`.

Reading:

```ts
const arrivals = readersFor(network).flatMap((reader) =>
  rumorsTo(reader.circle.key.pk).flatMap((rumor) => parsePointer(secp, rumor, reader, now) ?? []),
);
const offers = mergeArrivals(arrivals); // skip the keys of my own offers
for (const received of offers.values()) {
  const stored = received.bodies
    .flatMap(({ key }) => rumorsTo(key.pk).flatMap((rumor) => parseBody(rumor, received.offerPubkey, key.pk, now) ?? []))
    .reduce<StoredOffer | null>(storeBody, null);
  const version = stored && visibleOffer(stored, received, now); // null: paused, ended, expired, or no longer for me
  const connection = closestFirst(received.readers.map(({ route }) => route)).map((route) => routeText(route, nameOf));
}
const oneRowEach = crowdedCircles(arrivals, now);
```

Photos: remove metadata and resize, `encryptFile`, upload the bytes, and put `{ ...file, urls, mimeType, … }` in
`images`. Readers use `decryptFile`.

## Requests and chat

```ts
// Ask about an offer. The key is made for this offer only.
const me = requestKey(secp, root, received.offerPubkey);
const pair: ChatPair = { offer: received.offerPubkey, request: me.pk };
const proof = proveRequest(received, me.pk);
if (!proof) return;
const content: ChatContent = { type: "request", text, relays: myRelays, proof };
const message = newChatMessage(content, { me: me.pk, pair, known: [], now });
storeMessage(pair, message);
// Repeat with the same stored message until one relay takes it. The receiver sees it once.
const wrap = () => chatWrap(secp, message, me, pair, unixNow());
pool.publish(version.offer.relays, wrap, { lane: "market", urgent: true });

// Any chat, from both sides
const messages = [...rumorsTo(me.pk).flatMap((rumor) => parseChatMessage(rumor, pair) ?? []), message];
const state = chatState(messages, pair, me.pk);
```

- **The author** reads requests with `offerKey(secp, root, offer.id)`. The other key of the pair is `rumor.pubkey`.
  `checkRequest` says how the person is connected, `requestText` puts it into words. On `null` drop the request.
- **Later messages** are made the same way, with all known messages in `known`. They go to the relays that the other
  side named: `offer.relays`, or `state.request.relays`.
- **Trade**: send `{ type: "trade", re: state.request.id, n: state.nextTrade, trade }`. `state.trade.agreed` is true
  only for an approval of exactly these terms. `state.earlierTrades` are the proposals before it.
- **Who ended it, and why**: `state.decided` is the message that made the phase.
- **Reveal**: answer `state.reveal.open` with `reveal-ok` or `reveal-no`. When `state.reveal.due` is set, the other side
  has answered, so send my values for `due.fields` with `re: due.id`. When `state.reveal.waiting` is set, I answered and
  theirs have not arrived.
- **Fewer fields**: a question is answered with all its fields or not at all. To show less, or other fields, send the
  two messages of `answerWithOtherFields(state.reveal.open, state.request.id, ["name"])`: a no and a question of my own.
  They have to agree again.

```ts
// `signer` is the nostr identity, or createLocalSigner over the discovery key of the phone number.
const revealProof = await proveReveal(signer, { from: me.pk, to: pair.offer, ask, values });
for (const answer of state.reveal.received) {
  const { npub, phone } = checkReveal(secp, me, pair.offer, answer, directories, now);
  // `npub` is verified. The phone is verified when looking up the revealed number gives `phone.hash`.
}
```

## Relays

| Lane | Carries | Relays |
|---|---|---|
| `{ inbox: key }`, one per discovery key | Reading friend messages, and the discovery event of the same key | `roles.inbox` and my own |
| `discovery` | Downloading discovery events and sending friend messages | `inboxRelaysFor(friend.relays, roles.inbox)` |
| `market` | Pointers, bodies, chats | Named by each target, body and chat |
| `signer` | Remote signer (NIP-46) | Named by the signer |

Lanes never share a connection, so a relay cannot tie a discovery key to the offers it receives. At most 24 relays that are
not `isOwnRelay` are followed at a time, because strangers choose them. `onProblem` reports the others, and they start when
there is room. So an offer should name at least one recommended relay. `roles` are the relays
recommended by the directories, `DEFAULT_ROLES` without one. `probeRelay` tests a relay that the user adds, and
`assignRoles` sorts tested relays by use. Personal relays are added to `roles.inbox` for reading. Do not add them to
`marketRelays`.

## Left to the app

- **Directory client**: blinding, proof checks and quota. Feed the results to `discoveryHash` and `contactSecret`.
- **Unknown servers**: relays and photo addresses in an offer are chosen by its author, who could log readers' IP
  addresses. Connect to servers the user does not have yet only after thinking about this.
- **Limits**: store at most 50 new offers per circle and day, and few chat messages from a sender whose request is not
  accepted. Download no photo before it is on screen.
- **Clean up**: delete a `StoredOffer` when `forgetAt` has passed and none of its pointers is left.
- **Phone numbers**: `telIdentifier` handles a leading 0 only. Skip numbers for which `isPersonalNumber` is false.

## Platforms

Needs `WebSocket`, `fetch`, `crypto.getRandomValues`, `performance.now`, `TextEncoder`, `TextDecoder`, `URL` and `URLSearchParams` as
globals. Bare Hermes lacks the last two and random values, so the app has to provide them. `nostrKeyFromRoot` is the only
function whose curve work bypasses `Secp`. Android signer apps (NIP-55) are not implemented, see `src/signer/nip55.md`.

## Wire details the spec leaves open

| Detail | Value |
|---|---|
| Kinds | discovery 31599, attestation 1599; inside wraps: friend 1596, pointer 1597, control 1598 |
| Secret of a friend circle | `bytes("circle/<M pubkey hex>")` with the seed from the `circle` message as input. So a circle belongs to one mailbox |
| Proof in a `circle` message | Tag `proof`: HMAC-SHA256 with the NIP-44 conversation key of `M` and the receiver's `D`, over sender `D`, receiver `D` and `"grant"`. It shows that the sender owns `M` |
| MAC key of a circle | `bytes("mac")` with the circle's secret as input |
| Key of the request MAC | `bytes("request")` with the body secret as input |
| Price | `["price", amount, currency, per?]`. A range adds `["price_max", amount]`, free is `["price", "0"]`, "make me an offer" has no price tag |
| Areas | Pairs of `["location", name, kilometres]` and `["g", cell]`, matched by their order |
| Payments | `pm` with `cash`, `bank`, `lightning`, `onchain` or `other`. Unknown ones are read as `other` |
| Status | `active`, `paused`, or `sold` for an ended offer |
| Payment of a trade | `pm` as in offers. It takes the place of the network, because cash and a bank transfer are agreed on, too |
| Reason of a decline | The content of the `decline` message, up to 5,000 characters. May be empty |
| Id of a trade | The id of the message that proposes it |
| `replaced` | Kind 30402 with the single tag `["status", "replaced"]` |
| Relays of a body and of an epoch | Fixed. A new one starts when none of its relays is mine any more |
| Date of wraps and seals | Up to 1 day back. Readers go back 2 days and 1 hour before the last contact |
| `created_at` of a body | Time of the edit. It decides between equal revisions |
| Trade numbers | Count per request, and only up to 100 above the number of proposals |
| Bodies per offer | A reader follows the 3 newest by pointer time |
| Server addresses from others | Only `wss://` and `https://`. `allowLocalServers()` is for tests |

`test/vectors/keys.json` has test vectors for keys and MACs, made by the separate implementation in `keys.py`.

## Development

```sh
bun install
bun run typecheck
bun run test
bun test/net/live.ts   # real relays, throwaway keys
```
