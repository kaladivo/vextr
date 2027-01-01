# Vextr protocol, draft 9

A marketplace between friends and friends of friends on ordinary nostr relays. No server is given a list of who knows whom. Section 8 says what servers can still work out.

Everything private is a NIP-59 gift wrap: rumor, seal (kind 13), wrap (kind 1059), NIP-44 v2. Section 11 lists kinds and tags.

## 1. Keys

The account root is 16 random bytes. People save it as their **recovery key**: the root in bech32 (BIP-173) with the prefix `vextr`, 38 characters that start with `vextr1`. Reading one ignores white space and letter case, and refuses any other prefix or length and a wrong checksum.

`bytes(label) = HKDF-SHA256(ikm = root, salt = "vextr/v1", info = label, length 32)`
`sk(label)`: `bytes(label)`; while it is zero or not below n, use `bytes(label + "/" + counter)` from 1.

| Key | Label | Purpose |
|---|---|---|
| Discovery `D_i` | `discovery/<identifier>` | One per phone number or npub, so strangers cannot link them |
| QR discovery `D_qr` | `discovery/qr` | For adding friends by QR. No attestation, unlinked to phone or npub |
| Circle seed | `circle/<epoch id>` (raw bytes) | Sent to friends. The circle's secret is `bytes("circle/" + M pubkey)` with this seed as input |
| Mailbox `M` | `mailbox/<epoch id>` | Private. Receives friends-only offers |
| Offer `O` | `offer/<offer id>` | Seals one offer; owner's side of its chats |
| Body `B` | `body/<offer id>/<generation id>` | Address of the offer body; its secret travels in pointers |
| Request `R` | `request/<offer pubkey>` | One per offer I answer |
| Report `P` | `report/<month>` | Signs what I report in one month, such as `2027-01` in UTC |
| Wrap | random | One per wrap. Never kept |
| Photo | `photo/<hash of the encrypted file>` | Uploads and deletes one file. Another one for each, so a server cannot group them |
| Evolu owner | `evolu` (raw bytes) | Storage and sync. Never appears in an event |

Epoch, offer and generation ids are 16 random bytes.

**Encoding**: labels are UTF-8. Hex is lowercase without a prefix. Public keys are 32-byte x-only. Secret key candidates are unsigned big-endian. Counters are decimal without leading zeros. Times are Unix seconds. Directory domains are lowercase ASCII without a trailing dot, sorted by byte order.

**Our own clocks**: devices can disagree about the time, so a new epoch or body generation is stamped `max(now, stamp of the one it replaces + 1)`. The highest stamp wins, then the lowest id.

**Nostr identity `N`**: an imported nsec, or held by a signer (NIP-46 everywhere, NIP-07 in browsers). Used only to prove an npub to a verifier and to reveal it to one person. No app key derives from it. Recovery is the recovery key only.

**Identifiers** are `tel:+<digits>` and `nostr:<hex>`. The second one is an input for hashes and only looks like a NIP-21 link. A phone number has exactly one spelling, the same in every app and in the verifier, or two people who saved it get different hashes. SERVICES.md says which one.

**Follows and private lists** are read when the user opens their screen, not before: the relay list of `N` (NIP-65), the follow list (kind 3) and the follow sets (NIP-51, kind 30000) from two profile relays, then the lists again from up to three write relays of `N`. Names come from the same relays, and each relay is asked only about those whom the ones before did not know. Signer apps are met on two more relays. None of all these may be a relay from section 7 or one of my own, which would learn who reads which circle. The app leaves out every host that has such a relay.

- **Sets**: the newest event of every `d` counts, with its public `p` tags and the private ones in `content`, a JSON array of tags in NIP-44 v2 from `N` to itself. The signer of `N` opens them while the screen is open. Content that is no NIP-44 payload is never shown to it. Sets named mute, block and the like are skipped. The app only reads these lists and publishes none.
- **Names** of people who are only in a private list are asked for on a connection of its own, and only from the profile relays. That connection still has the same IP address as the one that asked about `N`.
- **Linky** publishes contacts as such sets, on nostr.linky.fit and nostr.eu.freedomrelay.dev. Both carry circles (section 7). By asking them about `N`, the app shows them the npub from the IP address that also reads the circles. So they are asked only after the user taps "Find Linky contacts", which says so, each time the app runs, on a connection of its own, and only for kind 30000 of `N`.

## 2. Verifier and directories

See SERVICES.md. A **verifier** checks an identifier once, a phone number with one SMS code, and signs an attestation for `D_i`. **Directories** hold the keys of contact circles. They never see an identifier and trust the attestations of the verifiers they accept, so one code is enough for all of them. Both evaluate blinded identifiers (RFC 9497 VOPRF, ristretto255-SHA512) for attested keys. Clients pin the keys of each and check every proof.

- **Discovery hash** comes from the verifier. It has no contact circle key. `D_i` publishes its attestation as an addressable event with `d = hash`. While there are fewer than about 10,000 valid discovery events, clients download all of them and match locally, so no relay learns whose hashes they look for. Junk does not count, because anybody can make it for free. Past 10,000 they ask once more by hash: for their contacts on a connection of its own, and for themselves on the inbox connection of the key in question. When several keys claim one hash, section 11 says which one counts.
- **Contact circle** of phone number X:
  `K_X = HKDF-SHA256(ikm = out_1 || out_2, salt = "vextr/v1", info = "contact-circle", 32)`, where `out_j` is directory j's output for X, with directories sorted by domain name. **Every circle** (contact circle, `C`, club) has one 32-byte secret, here `K_X`. Its nostr key is `sk("key")` and its MAC key `bytes("mac")`, both with that secret as input.
  Every configured directory must answer. No fallback to fewer. People meet only if they use the same directory set. The verifier is not part of it.
- **Which ones**: the app comes with one verifier and two directories, with pinned keys. The user can change the directories, never to fewer than two, and only to ones that accept the verifier. The verifier is fixed: people find each other only through the hashes of the same one.
- **Order of a lookup**: directories first, the verifier last. A contact is looked up when all of them have answered. Answers that arrived are kept while the others are asked again.
- **New numbers**: a directory lets each verifier vouch for a limited number of phone numbers per day that it has not seen before, and answers `verifier_daily_limit` past that. The client tries again after `Retry-After`. It never asks for another code because of it.
- **Somebody else with my identifier**: when the discovery event that counts for a hash of mine has another key, the app says so and offers to confirm the number or npub again. It also asks when my attestation has under 60 days left and cannot be renewed any more, and says so when it has run out.
- **Renewal**: an attestation is renewed when it has under 60 days left. One at a time with 1 to 6 days in between, so the verifier cannot tell which identifiers belong to one person.
- **Former holders**: a phone number can get a new owner. Once they have verified it, the verifier and the directories refuse the attestation of the former one. A directory learns of it from the first lookup of the new owner.
- Outputs are cached in Evolu. Only new contacts cost quota.
- **Report passes**: the verifier signs one `P` for each phone number and month without seeing it, with the blind signatures of RFC 9474, RSABSSA-SHA384-PSSZERO-Deterministic, 2048 bits, exponent 65537. The message is the 32 bytes of `P`. The blinding factor is `bytes("pass/<month>/<identifier>/<n in base64>")` with length 272, as a number modulo n. So all devices of a person send the same request and get the same answer, and the verifier can neither recognize the signature later nor tell that two numbers belong to one person. `n` is part of the label because one factor under two keys would show the verifier later which `P` it signed. An app also keeps the first key it saw for a month. An app with a confirmed number asks the first time somebody opens it in a month, also when nobody reports anything, so asking shows nothing. An npub gets no pass, because it costs nothing to make one.

## 3. Who can be reached

| Reach | Posted to |
|---|---|
| Friends only | `M` of every mutual friend |
| Friends of friends | The contact circle of every saved number that is not excluded, plus `C` of every mutual friend |
| Club | The club's circle key |

I read: my own `M` and `C`, the `C` of my friends, the contact circles of my saved numbers and of my own number, and my clubs.

What the app says when a post arrives through:
- my own number's circle: "Has your number"
- Eva's contact circle: "You both have Eva's number"
- a friend's `C`: "Also a friend of Eva"
- my own `C` or `M`: "Your friend". Never which one.

The details of every connection say that it shows how the offer reached you and that nobody vouches for the person. This holds for users and non-users alike.

**Popular numbers.** Offers from a contact circle with more than 30 distinct offers in 14 days are collapsed into one row ("41 more through Taxi AAA"), never muted, because offer keys are free and anyone with a number could otherwise silence its circle. Reported offers are the one exception. My own number's circle is never collapsed. Short codes and toll-free numbers are never looked up. A collapsed circle suggests excluding that contact from my own posts, but never does it by itself. Users can exclude any contact. Excluding someone stops posts through their number, but they can still see an offer through another contact we share. The app says so.

**Reported offers.** Whoever can read an offer can report it to its other readers. The report goes to each `B` that the reader follows, signed by `P`, 10 to 60 minutes later by chance, and only while somebody has the app open. A new pass starts that wait again, so the verifier cannot match the two times. Taking it back before that means that nobody was told. It is given up after 7 days without a pass or a relay.

An offer leaves the market when 3 different `P` with passes of the same month reported it. It moves to a list where the reader can show it again. It stays in the market of a friend of the author, which is everybody who got it through their own `C` or `M`, and of everybody who saved it, has an open request or chat about it, or showed it again. Of each `P` only the first 10 reports count that a reader can see, so nobody can empty a market. Months are counted apart, or one number would have two votes.

When I report an offer that came through my own `C` or `M`, it is only hidden for me. The author is my friend and could guess that it was me. The app does not tell the author of an offer that it was reported.

## 4. Mutual friends

Between `D` keys. Needed for friends-only reach and for `C`.

1. `hello`: attestation and inbox relays, plus `holds`, the id of the receiver's epoch that the sender has, or nothing. When that is not the epoch I last sent, I send my circle again, which repairs a device that lost its data. Only a hello newer than the last one from that person counts, so each message to a friend is dated at least one second after the one before. No plaintext identifier, and never my own epoch id, because that would link two identifiers of one person. If the receiver has the sender's number, the hash matches. If not, it is stored silently and re-checked when contacts change. Only a hello that can lead to a friendship is stored: from a friend, with a token of mine, or with a valid attestation for the key that wrote it. Without a friend or a current token behind them, at most 2,000 are kept per inbox.
2. When both have said hello and neither removed the other: `circle` with the circle seed, `M` pubkey, epoch id, epoch time, relays, and a proof: HMAC-SHA256 with the NIP-44 conversation key of (`M`, receiver's `D`) over sender `D`, receiver `D`, `"grant"`. Deniable. A wrong proof is dropped. After an invite, whoever opened it sends `circle` right behind the first `hello`, because whoever made the code gets it anyway. Then the other app has to run only once to answer and to post its offers. Everybody else gets it when both have said hello.

Deriving `C` from the seed and `M`, and proving `M`, stops a friend from passing off someone else's circle or mailbox as their own. Otherwise strangers would see each other as "Your friend".

**One pair of keys.** A friendship belongs to one of my `D` keys and one of theirs. A known friend who writes to another `D` of mine gets no reaction they could notice. Otherwise a QR friend could test which phone number is mine. The one exception: while neither has heard from the other yet and both said hello through different keys, the key the friend wrote to wins.

- **QR**: `D_qr`, relays, one-time token, chosen nickname. The `hello` that answers it carries the token and the scanner's own nickname, so neither side gets a nameless friend. A hello with the token counts as consent. Tokens work once, only at `D_qr`, and expire in a day, so that a link can also be sent to a friend who is not here now. The QR code holds the same web link, so any camera can open it. Token and nickname stay in every hello to that person, because only the newest one is kept for somebody who is offline. A late hello with a valid unused token asks the user, up to a month after the code was made. Repeats from the same scanner are the same request. A hello from someone who already is a friend uses the token up, too. If two devices disagree about who used a token, the earliest hello wins.
- **npub**: only people the user picks from their follows and private lists.
- **Epochs**: highest stamp wins, then lowest id (section 1). Each device compares the epoch each friend last received with the current one and sends what is missing, so two devices converge.
- **Two devices removing different people**: merge removals first. If the winning epoch was ever sent to someone who is now removed, start another. The app records every recipient of an epoch before sending it. Replacing a friend's key counts as removing the old key.
- **Removing someone** starts a new epoch and keeps the friendship as removed, with its key and identifier. Every active offer that reached them gets a new body generation (section 5). Contact circles cannot rotate, so exclusion there only stops my posts. The other side is not told.
- **Coming back after a removal** takes a decision of mine: I show a new QR code or link and they use it, I scan theirs, or I add them again after a reveal. An old hello, a used token, a new discovery event or a new key for the same identifier changes nothing. The friendship then starts over with a new hello. If the person never noticed the removal, their app still sees a friend, so it answers a scan of my code with a hello that carries the new token.
- **Blocking someone** is a removal that no code, scan or hello can undo. The user has to unblock them first, in a list of blocked people, and that alone does not make them a friend again. Blocking covers the key and the identifier of that person. Someone who comes back with a key I cannot tie to either, such as `D_qr` instead of a phone number, is a stranger to the app.
- **New key for a known friend**: ask once before replacing it. A stolen SIM must not silently receive a circle.
- **How many friends**: a `hello` to a mutual friend says how many mutual friends the sender has, as the highest of the steps 5, 10, 20 and 50 they reach. Below 5 it says nothing, and neither does a `hello` to anybody who is not a mutual friend yet. When the step changes, every mutual friend gets another `hello`, at random times within 3 minutes. The app adds the steps up, one for each friend who said nothing, and shows about how many people an offer for friends of friends reaches through friends. Friends in common count more than once, and nobody can count who shares a saved number.
- `hello` and `circle` wraps carry no expiry.
- A new circle goes to friends who hold the one before at random times within 3 minutes. Somebody who waits for a first or a lost one gets it at once.
- **After a restore** nothing is sent until every configured sync relay has finished a full round, so friends cannot arrive before the removals and exclusions do. One relay may hold older data than another. If any relay does not finish, or no data comes, the user reviews the contact list first. Otherwise an old hello from a removed person would let them back in. Changes that a lost device never synced cannot be recovered.
- `C` and `M` are shared by all friends, so two friends who know different identifiers of mine can find out they belong to one person. Accepted; stated in section 8.
- **First contact**: the discovery event lists the inbox relays of `D_i`. Delivery rules are in section 7.

## 5. Offers

**Body**: rumor sealed by `O`, wrapped to `B`. NIP-99 kind 30402 for items and services. Bitcoin offers use the same kind with NIP-69 tag names (`k`, `f`, `fa`, `pm`, `premium`, `layer`) because kind 38383 has no place for text. Contains id, title, text, price or bitcoin terms, ways to pay, up to 3 areas, up to 5 photos, languages, status, expiry, revision and inbox relays.

**Pause and end**: a paused offer disappears for its readers and comes back with a later revision, also after months. It is not renewed, and nobody new gets it meanwhile, but its photos are kept on the servers. An end is final. It wins over every other version, so another device cannot bring the offer back with an edit. Every revision that is active moves the expiry to 28 days from then, and no revision moves it back. The one exception corrects an offer that was written while the clock of its author ran ahead by more than an hour, which readers refuse: once the clock is right, it goes out again with the right times in a new generation. When the app changes several offers at once, such as renewing them or ending all of them, each revision gets its own random time within the last day, because equal times would show that the offers have one author.

**Pointer**: rumor sealed by `O`, wrapped to each target key. Contains `B` secret, body relays, expiry, target type, and `mac = HMAC-SHA256(MAC key of the target, O || B || target pubkey || type)`. For `M`, the MAC key derives from the friend's `C` secret. Posts with a bad MAC are dropped before anything is shown.

- The reader checks that the body's seal author is the pointer's seal author and that the body was addressed to the `B` in the pointer.
- **Narrowing the audience** (someone removed or excluded, reach reduced): the offer moves at once. It uses a new generation of `B`, and pointers go only to the remaining targets. Once a relay has accepted the new body, and every new pointer has reached a relay or a day has passed, the old body gets a last event that says nothing but `replaced`. That ends the old `B` for good and does not count as a revision of the offer. Without this, a removed friend would keep reading every edit. A message that still waits for its turn is checked again right before it is sent, so nothing goes to somebody who was left out in the meantime, also by another device. The same holds for messages to friends.
- **Two devices narrowing at once**: the app records every target of a generation before it sends the pointer. After devices merge, the winning generation (section 1) is checked against the merged audience. If it was ever sent to a target that is no longer in it, start another. Losing generations get `replaced`. A reader who holds several `B` for one `O` follows the 3 newest by pointer time and uses the highest revision that is not replaced.
- Edit, renew and end replace the body only: one event per relay. Pointers go out once per target, and again after 21 days.
- `revision` is an integer that keeps growing across generations. An ended version wins, then the highest revision, then latest `created_at`, then lowest rumor id. A body's `created_at` is the time of the edit, so the author's devices and all readers pick the same winner. Ended offers are remembered until their last expiry.
- Edits always go to the relays named in the pointer. Readers ask for `B` until the pointer expires, not only until the last body expires, so someone away for three weeks still finds a renewed offer. When a remaining friend's circle changes, only that friend's new pointer goes out now, and the offer moves to a new generation with its next revision, because holders of the old circle have already read the current text. New generations and epochs also start when none of the relays they name is mine any more. I keep reading every relay I ever named until its last use is over.
- **How long an offer stays**: a body lives for 28 days and a pointer for 35. The app renews an offer with under 14 days left, only while somebody has it open. The second posting of a pointer follows the same rule. So offers end 14 to 28 days after their author last opened the app. A background run renews nothing. Otherwise somebody could wake a chosen phone and watch which offer is renewed. What no relay has yet does go out in a run that the phone started by itself.
- **After a push only its own channel is answered.** Whoever knows an `O`, or a `D` found in a discovery event, can wake the phone behind it (section 9). A friend could leave a `hello` without a push, wake the phone through somebody's offer, and see by the answer whose offer it is. So a run that a push started sends only what belongs to the key that the push was for: `hello` and `circle` from that `D` key, and pointers to the friends who know that key. After a push for the chats it sends nothing. Everything else, also an automatic answer to a reveal, waits for the next run that the phone starts by itself, or until somebody opens the app. Readers refuse a body that expires more than 28 days ahead, and versions before draft 8 more than 14.
- The expiry inside the seal is what counts; relays are only asked. On the outside all of them expire after 35 days, so the time does not tell a body from a pointer.
- Nothing promises deletion.
- Posting is a reconcile step: (active offers x targets) minus (already posted). Targets are shuffled, and `created_at` and the outer expiry are randomised per wrap, so equal times do not group the pointers of one offer. It resumes after a crash, covers new friends, and paces itself under 5 events per second per relay.
- Images: metadata stripped, resized, AES-256-GCM with a fresh key and nonce per file, uploaded to two Blossom servers with the photo key of section 1. Key, hashes, urls and blurhash go in the body. A photo is ready when one server has it. The app asks the servers to delete a photo when it is removed from a draft or a published offer, when the offer ends, when its chat message is deleted, and when the account is deleted. It repeats that until each has answered, for up to 30 days, and never does it while an offer of mine uses the photo. Every week, while somebody has it open, it looks after the photos of all offers that have not ended. When a server lost one or keeps it for less than 45 more days (`Sunset`), which is longer than an offer can live until the week after, the app uploads the same file again.
- An area is a name, a geohash cell of about 5 km and a distance up to 500 km, never a position.

## 6. Requests and chat

NIP-17 between `R` and `O`: kind 14 text, 15 file, 7 reaction, 5 delete. Two things differ on purpose: the sender gets no wrap of their own, because it would show which two keys belong together and Evolu already syncs it, and the seal has no `expiration`, because NIP-59 wants its tags empty. Control messages share one kind with a `type` tag: `request`, `accept`, `decline`, `cancel`, `leave`, `trade`, `trade-ok`, `reveal-ask`, `reveal-ok`, `reveal-no`.

- `request` has the text, inbox relays, and a MAC over `(R, O)` with a request key derived from the `B` secret. That proves the sender could read the offer. It also shows what the two have in common, which the sender already sees on the offer: one MAC proof over `(O, R, circle pubkey)` for each friend's `C`, club and contact circle that the offer came through, in this order and at most 20, because a message has a size limit. With 20 the app says that there may be more. The owner recognizes only circles they have, too, and learns nothing about the others.
  - **The sender's own number** is proven only when the offer came in no other way, and never two of them, because that would show that both belong to one person. So a request with nothing but one contact circle is from Eva or from somebody who has Eva's number, and the app says so. Next to anything else it is always a number that both have.
  - **Direct friends.** An offer that came through my own `C` or `M` is from one of my friends, but I do not know from which. So I send one short MAC for the `C` of every friend of mine, and the owner looks for the one of their own current `C`. The list always has 128 entries, filled up with made-up ones from `bytes("friends")` of `R`'s secret key and sorted, so it does not show how many friends I have, also not when I ask about the same offer again. An owner can also test it with the `C` of other friends and learn which of them we share. My own `C` and `M` are never named, because that would name me.
  - For a friends-only offer everybody who has the current `B` is a friend, also without that list. In every other case without a valid proof the owner sees "No proven connection".
  - In a chat the other person is called "Direct friend" or "Friend of a friend", and the details list everybody in common.
- Relays for `O` and `R` travel inside messages. They are not published as kind 10050, because that would announce every disposable key. This deviates from NIP-17 on purpose.
- `decline` may say why. `leave` wins over every other answer, then `cancel`, then the last `accept` or `decline`.
- `trade` is a full proposal with an id: amount, price, rate, place, time and ways to pay, which for bitcoin include how it is sent. The id is the rumor id of the message that proposes it, which covers all its terms. Each proposal carries `n`, one more than the highest `n` its sender has seen in the chat. Proposals whose `n` is more than 100 above the number of proposals known for the request are ignored, so nobody can block the counter. The current proposal has the highest `n`, then the lowest id, whatever order messages arrive in. `trade-ok` names an id and counts only for the current proposal. `n` counts per request, and proposals ignored for a too high `n` are judged again when more arrive.
- **Reveal**: `reveal-ask` lists fields only (name, photo, phone, npub). `reveal-ok` names the ask it answers and carries the answering side's values, and the asker's app replies with its own. Nothing is sent before both agreed. Each ask is used once, and is answered with all its fields or not at all. A `reveal-no` closes its ask for good, whatever time a `reveal-ok` to the same ask claims, unless both sides have already sent their values. Only the newest ask in the chat is answered with values. To show fewer or other fields, the app sends `reveal-no` and then a `reveal-ask` of its own. A modified app could keep its own values back, and the app shows that the other side has not sent theirs.
- **Proof on reveal**, deniable: the revealing key (`N` or `D_i`) makes `nip44_encrypt(peer chat key, hash(sender chat key, receiver chat key, ask id, canonical values))`. The peer can check it, but could also have made it, so it proves nothing to others. Works with any signer that has NIP-44. A phone number counts as verified only with a current attestation whose hash matches that number and whose key made the proof. Name and photo are always self-chosen, and the app says so. Without a proof, the app shows the value as "not verified".

## 7. Relays

The roles of the default relays are pinned in the app. A relay that gates kind 1059 by AUTH serves one key per connection, so it fits the `D` inboxes only. Pointers, bodies and chats need an open one. The app opens several connections to one relay, although NIP-01 suggests a single one, so the relay cannot tie them together. The discovery event of `D_i` goes out on the inbox connection of `D_i`. What the user has just confirmed goes out at once, and all other discovery events one at a time with 1 to 6 hours in between, or relays would see which identifiers belong to one person. The connection that sends friend messages never carries an event signed by a `D` key, or a relay would see who befriends whom. `D` traffic and market traffic use separate connections and, where possible, different relays. Nothing is ever authenticated with `N`.

The recommended relays are pinned in the app, next to the keys of the servers. The app never takes over a list from a server it already uses, because whoever chooses the relays learns who reads which circle, and could hold posts back. A directory may suggest relays. The app shows them once, when the user adds that directory by hand, and pins them if the user agrees. Two people who use different directories do not meet anyway.

Clients use the union of their own list and the recommended relays, so two people with different lists still meet. Default roles: relay.nostr.net and nostr.linky.fit for `D`; nos.lol, nostr.linky.fit, nostr.eu.freedomrelay.dev for the rest.

The push service (section 9) reads all new wraps of nostr.linky.fit. At least one recommended relay for inboxes and chats must show them without a login.

Where an event goes:

| Addressed to | Published to | Read from |
|---|---|---|
| `D` | One relay from the recipient's discovery event and one recommended discovery relay | Own list plus all recommended discovery relays. The first 5 of them are named to friends: pinned ones first, then my own, then those of directories |
| Contact circle | Two recommended offer relays | All recommended offer relays |
| `C`, `M`, club | Relays named in the `circle` message or club link | The same |
| `B` | Relays named in the pointer | The same |
| `O`, `R` | Relays the recipient named in the offer body or `request` | The same |

**Own relays.** The app tests a relay with throwaway keys before it adds it, and again every 30 days. It must store wraps, let their recipient read them and support expiry (NIP-40 in its NIP-11 document). It then serves as an inbox. It gets the market role as well when anybody can read there and the recipient of a wrap cannot delete it. All readers of an offer hold the key `B`, so otherwise each of them could delete it for everyone.

A personal relay list adds places to read and publish. It never replaces the recommended ones for contact circles and first contact. Epochs, body generations, requests and offers must name at least one recommended offer relay. Posting to the relays named by others uses only those that are recommended or in my own list, and that is always at least one.

A relay of my own that is not recommended would connect my offers, chats and numbers, because hardly anybody else uses it. So it is named only to friends: in the QR code and its link, `hello` and `circle`. Offers, bodies, requests, clubs and discovery events name recommended relays only.

**Servers chosen by strangers.** A relay or photo server named in someone's offer would learn the IP address of every reader. The app connects by itself, to read or to publish, only to recommended ones and those the user chose. Joining a club adds its relays after a screen that names them. A photo elsewhere loads only after a tap that names the server.

Subscriptions ask for kind 1059 alone, 200 keys per filter and more only when a relay allows too few filters, and remove duplicates by rumor id. Wraps and seals are built when they are sent and dated up to one day back. The read position is kept per key with an overlap of two days and one hour. A newly added key is read back 37 days, except `D` inboxes, which are read from the beginning because friendships do not expire. Every receiver checks: wrap signature, seal signature, seal author equals rumor author, rumor id, expiry, size limit.

## 8. What this does not hide

- **All directories together** can compute every contact circle without anyone noticing. They could read friends-of-friends offers and rebuild an author's address book from the circles holding one offer. While one operator runs all of them, that operator can do it alone, and the app says so. One directory alone can compute only its own part. It sees when somebody looks up contacts, how many, and from which IP address, and it can recognize a person whose number it knows. It never sees whom they look up.
- **The verifier** sees the numbers and npubs it verifies and could attest a false key. It answers a part of every lookup, too. So for each phone number it knows, it sees the IP address, the time and how many contacts were looked up, but not which. It can list the phone numbers of all users and which app key belongs to each, by trying every number. So can anyone who steals its seed.
- **A dishonest or hacked verifier** could sign numbers it made up and spend their lookups at the directories, which gives it contact circles without being a directory. It can only do so by asking every directory. Each directory limits how many new numbers one verifier may bring per day, logs how many there were, and alerts its operator when the limit is reached. That stops it from looking up everybody at once. It does not stop it from looking up the address book of one chosen person. Collecting slowly, it could cover a country the size of Czechia in about half a year without an alert, if no operator looks at the totals. It could also use the lookups of real people it verified. The directories see how much is asked, not about whom.
- **Whoever sends the only SMS must be trusted not to invent numbers.** This includes the SMS provider, which decides whether a code was right. Closing this needs a second party that checks numbers, and so a second code. We chose one code.
- Anyone who has a number and lookup quota can read and post in that number's circle, permanently, including archived posts. They can compare circles to learn which of the numbers they looked up an author has saved.
- Anyone with your number and quota can find out that you use Vextr. For npubs there is no real quota: making one costs nothing, and each new one can look up 1000 others. The verifier only slows this down, to 20 new npubs per IP address and day. So expect that anybody can test whether an npub uses Vextr.
- **A former holder of your number** can look up contacts with it until you verify it, and may have used up lookups that you share with them. They can still read and post in the circles whose secrets they already have.
- Anybody can stop the codes for a number they know, for an hour with three requests and for a day with five. The number is only not verifiable during that time. Nothing that was verified is lost.
- Contacts in common may be enough to guess an author.
- **On an open relay anybody can watch, not only its operator.** Whoever knows a key sees at once when a wrap for it arrives. `D` keys are public in discovery events. All readers of an offer know its `O`, so they can count the requests and messages its author gets and see their times.
- Relays and photo servers are asked to delete, and nobody can check that they did. An account that is deleted leaves its open chats first. When it is deleted without a connection, its discovery events stay until the attestation expires, and its photos until the servers drop them. Its registrations at the push service end after 15 days at the latest when it is deleted with nothing but the recovery key, because only the phone knows its push addresses. With a connection all discovery events are taken back in one go, so a relay can see by the time that they belong together. The empty event that takes one back shows the hash until the attestation would have expired.
- A relay sees IP addresses, which keys one connection asks for, and which keys it sends to, at the moment it happens. The keys asked for are an address book under fixed pseudonyms, and a relay with quota can resolve any number it looks up. Sending shows which connection posted an offer and to how many circles, and which two chat keys talk to each other. Random timestamps hide this from people who read the relay later, not from the relay. A reader who is online all the time also sees which offers are renewed at the same moment. Tor or a VPN hides the IP address only.
- After a restore with the recovery key and no Evolu data, offers, chats, clubs, exclusions and the lists of removed and blocked people are gone. Old offers stay visible until they expire, at most 28 days, and nobody answers requests to them.
- Somebody who wakes a phone through one key and right after that through another may notice that the second answer comes about a second sooner, because the app is still running. Measured often enough, that shows that both keys belong to one phone. Nothing hides it.
- The expiry of an offer shows its readers on which day its author last opened the app and renewed it, or edited it.
- **The push service**, for those who use it, sees which push address belongs to which `D`, `O` or `R` key, when something arrives for it, and the IP address at registration. From IP address and time it can guess that several addresses are one phone. For two people who both use it, it can tell that two chat keys write to each other. Together with the verifier it knows the number behind a `D` key. It never sees who sent a friend message, what is in any message, a circle or a contact. The relay it reads sees the same today, but the service keeps its list for two weeks. The push server and the app that wakes the phone learn its IP address, that it has Vextr, and when it is woken.
- The text of a deleted message is removed from the app's tables. The encrypted history that Evolu keeps on the user's devices and sync servers still has it, and whoever has the recovery key can read it.
- Anybody can flood a relay with false discovery events. The app reads up to 20,000 events per relay, so somebody who floods all discovery relays can keep new contacts from finding each other. People who are friends already are not affected.
- **Three phone numbers can hide an offer** from everybody who does not know its author, and they can belong to one person. Each can do that to 10 offers a month for each reader. An author who posts the same again starts without reports, and so does one who moves an offer to a new `B`, for readers who come later.
- **Reports carry no name, but they are not invisible.** All reports of one person in a month have the same `P`, so whoever reads several of these offers sees that one person reported them. Everybody who has `B` can read them, also the author with a changed app. With few readers that can be enough to guess who it was. A relay sees which connection sends something to a `B` without being its author, and that is a report. The time inside is a random one of the last day, but the relay and everybody who watches it see when it arrives.
- **The verifier** can make as many passes as it likes, and so hide offers from whoever can read them. It could show one person a key of their own to recognize their reports, but these count for nobody else. With a key that is not a real RSA key it could test whether a second or restored device belongs to a `P` it has seen, because apps do not ask for a proof of the key. Together with a relay it can match IP addresses. It sees which numbers were in use in a month, because each asks for its pass.
- A friend can leak `C`. Resetting the circle ends it.
- Two of my friends who know different identifiers of mine can link them.
- With fewer than five friends, "Your friend" is easy to guess. The app says so.
- **Who asks about an offer shows its author everybody they have in common**, as the offer showed them. The names together can be enough to guess who it is. The app says so next to the text box. An author who saves many numbers can find out which of them somebody who asks has saved, too.
- My friends learn about how many friends I have, and about when that passes 5, 10, 20 or 50. It tells them among how many people the author of an offer that says "Also a friend of" me is. Who says nothing has fewer than five friends or an older app.
- **The SMS provider** sees every number that asked for a code, and when the code was sent and checked. The verifier does not send it IP addresses or app keys. Public attestations only name the day, so the provider cannot match their times with its own. On a day with few new users it can still guess. So can a provider that also watches the relays and sees at which moment a new discovery event appears.

## 9. Notifications

Phones check relays in the background when the system allows it. On iOS that can take hours. A run ends when nothing is left to read or to send, after 60 seconds at most. So it also answers a new friend and posts the offers to them. It connects to no relay before it knows what the other devices of the account changed, because one of them may have ended an offer or blocked somebody. But it waits at most 20 seconds for a sync server. It renews nothing, and after a push it sends only what belongs to the key that the push was for (section 5). The reminder that offers end in a day is planned ahead on the phone.

A device can also register its `D`, `O` and `R` keys at a push service (SERVICES.md), never `M`, `B`, a circle or a club. A phone uses one push address for each `D` key and one for all chats: the newest 20 offers that have not ended, and the newest 20 chats with a message in the last 14 days, also about offers that have ended, but no blocked ones. It registers again every 3 days, also in the background. A browser has only one address and registers only the chats, while the app is open. The service reads new wraps from an open relay and sends a push that says nothing about them.

A phone then reads its relays and writes the notification itself. In a browser only a worker wakes up, which cannot read relays, so it shows a fixed text that the page has sealed for it, and nothing while the page is visible. It has no `D` keys at the service, because a notification for every offer of a friend would say nothing. Senders do nothing, and the app has to work without any push.

## 10. Client limits

Wraps over 65,536 bytes are dropped before decryption and rumors over 16,384 bytes before parsing. At most 32 million characters wait for decryption per relay; past that the client drops the connection and continues later from its read position. At most 50 new offers per circle per day are stored. Past that a line under that connection says that more were not loaded, also for my own number. At most the 3 newest bodies per offer key are followed, and at most 24 relays named by other people at once; own and recommended relays always have room. Addresses from other people must be `wss://` or `https://`. Before a request is accepted only 20 messages per sender are stored. Hellos of strangers have a limit, too (section 4). At most 10 reports with a valid pass are stored for each offer and month, one from each `P`. Media over 5 MB is not downloaded, and nothing downloads before the offer or chat is on screen.

The servers have limits, too, listed in SERVICES.md. For clients these matter: at most 10 photos of one server download at once per IP address and 3 upload, a request to a verifier or directory ends after 20 seconds, and one lookup batch has up to 100 contacts. After a 429 the client waits as long as `Retry-After` says. Requests to a verifier or directory are signed with the time of the server, so they work with a wrong clock, too. When the clock is wrong by more than 10 minutes, the app asks the user to set it.

## 11. Wire formats

Kinds, all provisional: discovery 31599 and attestation 1599 are public. Friend 1596, pointer 1597 and control 1598 exist only inside wraps, next to the kinds of NIP-17 and NIP-99 and the report 1984 of NIP-56.

`[relay, …]` below means up to 5 tags `["relay", url]`. At least one must be usable, or the message is dropped. "HMAC" is HMAC-SHA256 over the raw bytes of the keys in the order given, then the text in UTF-8. Attestations travel as the JSON of the signed event.

**Attestation** (kind 1599, signed by the verifier, empty content): `["p", D_i]`, `["hash", discovery hash]`, `["domain", verifier domain]`, `["scheme", "tel" | "nostr"]`, `["verified_at", …]`, `["expiration", …]`. All times are the start of a day in UTC. When the identifier was already verified that day, `verified_at` is one second more than last time, so the later one always wins, and `created_at` is never before it. It expires one year after `created_at`, and at the latest two years after `verified_at`. A renewal copies `verified_at`. Two renewals on one day are the same statement.

**Requests to a verifier or directory** are signed with a NIP-98 event (kind 27235) that has one more tag, `["challenge", …]`. SERVICES.md has the details. An npub signs one of them, when it is confirmed.

**Discovery event** (kind 31599, signed by `D_i`): `["d", discovery hash]`, `["expiration", …]` equal to the attestation's, `[relay, …]` of the inbox. Content is the attestation. It is taken back by its replacement: the same kind and `d`, empty content, and the same `expiration`, because until then anybody could publish the old event again. The app repeats that until every relay that may hold the event took it. A NIP-09 deletion would keep the hash public for good, and some relays ignore it for addressable events.

- `created_at` is a random second of the day before in UTC, or one second more than the last event for this hash when that is later. So the time does not show when the number was verified, and a second event on the same day still replaces the first. The same goes for the empty one. The start of a day would give all events one time, and relays, which are read page by page, could not deliver more than one page of them.
- When several keys claim one hash, the attestation with the newest `verified_at` counts, then the one with the newest `created_at`, then the newest discovery event, then the lowest event id.

**Friend messages** (kind 1596, empty content, no expiry):

| `type` | Tags |
|---|---|
| `hello` | `["attestation", json]` for the key that writes (none for `D_qr`), `["token", 16 bytes]` and `["name", …]` after a scan, `["holds", epoch id]`, `["friends", "5" \| "10" \| "20" \| "50"]` only to a mutual friend, `[relay, …]` |
| `circle` | `["epoch", id, time]`, `["seed", 32 bytes]`, `["mailbox", M pubkey]`, `["proof", mac]`, `[relay, …]` |

The proof is HMAC with the NIP-44 conversation key of `M` and the receiver's `D`, over sender `D`, receiver `D`, `"grant"`. The secret of the circle is `bytes("circle/<M pubkey hex>")` with the seed as input.

**Links**: `vextr:friend/<payload>` and `vextr:club/<payload>`, or `https://<web app>/friend#<payload>`. The payload is base64url without padding of a JSON array: `[pubkey, token, expiry, name, relays]` for a friend and `[secret, name, relays]` for a club, with binary values in base64url. Names have up to 60 characters.

**Pointer** (kind 1597, empty content): `["body", B secret]`, `["target", "contact" | "friend" | "mailbox" | "club"]`, `["mac", …]`, `["expiration", …]`, `[relay, …]` of the body. The MAC is HMAC with the MAC key of the target, over `O`, `B`, target key, target type.

**Body** (kind 30402, content is the text):

| Tag | Value |
|---|---|
| `d` | Offer id |
| `t` | `bitcoin`, `item` or `service` |
| `k` | `sell` or `buy`, what the author does |
| `title`, `published_at`, `expiration`, `revision` | `revision` starts at 1 |
| `summary` | The first line of the text, up to 100 characters. For other NIP-99 clients, Vextr does not read it |
| `status` | `active`, `paused`, or `sold` for an ended offer. Readers hide a paused one until a later revision is active. `sold` is final |
| `location`, `g` | Up to 3 areas: `["location", name, kilometres]` and `["g", geohash cell]`. The first `location` belongs to the first `g`, and so on. A different number of the two makes the offer invalid |
| `remote` | `true` when no meeting is needed. Allowed next to areas. Only for items and services, because bitcoin is traded for cash |
| `pm` | On every type of offer, one tag with all ways to pay, as in NIP-69: `["pm", "cash", "lightning"]`. They are `cash`, `lightning`, `onchain`, `other`. Unknown values are read as `other`. Bitcoin offers have only `cash` |
| `price` | Items and services: `["price", amount, currency, per?]` with `hour`, `day` or `month`. A range adds `["price_max", amount]`. Free is `["price", "0", "EUR"]`, because NIP-99 wants a currency. Without a price tag it is "make me an offer" |
| `f`, `fa`, `premium`, `layer` | Bitcoin: currency, `["fa", min, max]`, percent, and one `layer` with the ways to send the bitcoin (`onchain`, `lightning`) |
| `language`, `imeta`, `relay` | Up to 10 languages and 5 photos. The relays are where the author reads requests |

The rumor's `created_at` is the time of the edit. A replaced body is a kind 30402 event with the single tag `["status", "replaced"]`.

**Report** (kind 1984, only inside a wrap, empty content), author `P`, wrapped to `B`, on the relays of the pointer:

| Tag | Value |
|---|---|
| `p` | `["p", O, reason]` with `scam`, `goods`, `sexual`, `hate`, `child` or `other` |
| `pass` | `["pass", month, signature]`. The signature is 256 bytes in base64 with padding |
| `expiration` | 35 days after `created_at`, which is a random time within the last day |

A reader drops it when `O` has no body at this `B`, when the reason is unknown, when the month has not begun, or when the signature is not one of the key that the verifier had for this month. While the reader does not know the key of a new month, or has not read the body yet, the report waits in memory. The signature is checked first, so made-up reports cannot take that place. Clients that do not know this kind ignore it.

**Photos** use the tag names of NIP-17 kind 15: `file-type`, `encryption-algorithm` (`aes-gcm`), `decryption-key`, `decryption-nonce` (12 bytes), `x`, `ox`, `size`, `dim`, `blurhash`, `fallback`. In a chat message the first URL is the content. In offers and reveals everything sits in one `imeta` tag that begins with `url`, and `file-type` is called `m` as in NIP-94.

**Control messages** (kind 1598, with `["type", …]` and `["p", receiver]`). `e` names the message that this one answers:

| `type` | `e` | Other tags and content |
|---|---|---|
| `request` | none | `[relay, …]`, `["proof", mac]`, up to 20 `["circle", pubkey, mac]`, and `["friends", mac, …]` with 128 entries if it came through my own `C` or `M`. Content is the text |
| `accept`, `cancel`, `leave` | request | |
| `decline` | request | Content is the reason, up to 5,000 characters. May be empty |
| `trade` | request | `["n", number]`, and each that is agreed on: `["sats", amount]`, `["price", amount, currency]`, `["rate", amount, currency]`, `["location", place]`, `["time", seconds]`, `pm` as in offers |
| `trade-ok` | trade | |
| `reveal-ask` | request | One `["field", …]` each for `name`, `photo`, `phone` or `npub` |
| `reveal-ok` | reveal-ask | `name`, `phone` (`tel:+…`), `npub` (`nostr:<hex>`), `imeta`, up to two `["proof", pubkey, ciphertext]`, `["attestation", json]` |
| `reveal-no` | reveal-ask | |

- The `proof` of a request is HMAC with `bytes("request")`, with the body secret as input, over `R`, `O`. The MAC in `circle` uses the MAC key of that circle, over `O`, `R`, circle key. One in `friends` is the first 8 bytes of the same with `"direct"` after the keys. Versions before this read only the first `circle` and ignore `friends`.
- The proof of a reveal encrypts the hex SHA-256 of the JSON array `["vextr/reveal/v1", sender key, receiver key, ask id, name, ox of the photo, phone, npub]`, with `null` for what is not revealed.
- A deletion (kind 5) has one `e` for each message and a `k` with their kind.
- Texts have up to 5,000 characters. Relays are asked to keep chat messages for 90 days.
- A message never gets an earlier time than the newest one its sender has seen, up to a day ahead of the sender's clock.

`packages/core/test/vectors/keys.json` has test vectors for keys and MACs, `rfc9474.json` next to it the one of the blind signature.
