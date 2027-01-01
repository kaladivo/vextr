# Vextr services

Four small servers. Each one runs alone, has its own seed and database, and can be hosted by anyone.

| Service | What it does | What it never has |
|---|---|---|
| `services/verifier` | Checks a phone number with one SMS code, or an npub with a signature, and signs an attestation for an app key. Renews attestations. Answers blind discovery lookups. Signs one report pass a month for each number, without seeing it | A contact circle key |
| `services/directory` | Holds one contact circle key and answers blind circle lookups for people attested by a verifier it accepts. The app needs two or more and combines their answers. Different people should run them, which is not yet so for the two defaults | A phone number, an npub, an SMS provider, a way to attest |
| `services/media` | Blossom server for encrypted photos | A key to open them |
| `services/push` | Wakes a phone or a browser when something arrives for one of its keys | A message, a sender, a circle, a phone number, a key to read its own pushes |

A person confirms their number **once, with one code**. Every directory trusts the attestation that comes out of it.

The verifier also answers discovery lookups because the hash in an attestation and the discovery hash come from the same key, and it sees the numbers of users anyway. Two services would have to share that key.

Shared code: `packages/service-client` is the wire protocol and the client that the app uses. `packages/server-kit` is what the services have in common: HTTP, SQLite, limits, metrics, clock, config, start and stop, and blind lookups. `packages/phone-numbers` reads phone numbers, for the app and the verifier. Bun 1.4.5, no framework. Dependencies are @noble/curves, @noble/hashes, @noble/ciphers and, for the verifier, libphonenumber-js.

## Config (environment)

All services:

| Variable | Default | |
|---|---|---|
| `DOMAIN` | required | The one domain of this service. It is part of every signed request. When the one of a verifier changes, every number and npub has to be confirmed again |
| `STATE_DIRECTORY` | required | Database and photos. systemd sets it |
| `SEED_FILE` | required | 32 bytes as hex. All keys come from it. A systemd credential |
| `HOST`, `PORT` | `127.0.0.1`, `3000` | |
| `REQUESTS_PER_MINUTE` | `60` | Per IP, every request that is not a read |

Verifier and directory:

| Variable | Default | |
|---|---|---|
| `LOOKUP_QUOTA`, `LOOKUPS_PER_WEEK` | `1001`, `250` | Per verified identifier: starting amount and cap, weekly refill. 1000 contacts and the person's own number |
| `CONCURRENT_BATCHES` | `2` | Lookup batches computed at once. 20 more wait in line |

Verifier:

| Variable | Default | |
|---|---|---|
| `OTP_PROVIDER` | none | `prelude`, `fake`, or empty to verify npubs only (refused when a token is set). `fake` accepts the code 000000 and refuses to start with `NODE_ENV=production`, or when `DOMAIN` is neither local (`localhost`, `*.localhost`, `*.test`) nor a private IP address |
| `PRELUDE_API_TOKEN` | | Required with `prelude` |
| `SMS_COUNTRIES` | all | Calling codes such as `+420,+421`, to send codes only there. Whether a message arrives in a country depends on the SMS provider, your account there and the network of the phone |
| `SMS_PER_NUMBER_HOUR`, `SMS_PER_NUMBER_DAY` | `3`, `5` | Past them the answer is `too_many_codes`. Anyone can do this to any number, see below |
| `SMS_PER_IP_HOUR`, `SMS_PER_IP_DAY` | `5`, `10` | Many phones of one mobile network share an IPv4 address |
| `SMS_PER_COUNTRY_DAY` | half of `SMS_PER_DAY`, or all of it with `SMS_COUNTRIES` | For each calling code, see "SMS pumping" below. Raise it when most of your people are in one country |
| `SMS_PER_DAY` | `40` | For everybody together. It caps the bill, but four networks can use it up, and a home with IPv4 and IPv6 counts as two. Raise it together with `SMS_PER_IP_DAY` |
| `NPUBS_PER_IP_DAY` | `20` | npubs that one IP may confirm for the first time in 24 hours |

Directory:

| Variable | Default | |
|---|---|---|
| `ACCEPTS` | required | Comma list of `domain=pubkey`: the verifiers whose attestations allow lookups |
| `NEW_NUMBERS_PER_DAY` | `50` | Numbers the directory does not know that each verifier may vouch for in 24 hours. Keep it just above `SMS_PER_DAY` of the verifier |
| `DISCOVERY_RELAYS`, `OFFER_RELAYS` | none | Suggested relays for first contact and for offers. The app shows them once, to somebody who adds this directory by hand |

Media:

| Variable | Default | |
|---|---|---|
| `MEDIA_MAX_BLOB_BYTES`, `MEDIA_MAX_TOTAL_BYTES` | `5000000`, `4000000000` | When full, the oldest blobs go first |
| `MEDIA_MIN_FREE_BYTES` | `200000000` | Kept free on the disk. Below it the oldest blobs go, too |
| `MEDIA_LIFETIME_DAYS` | `90` | After the last upload of the same blob. The app uploads the photos of its offers again when they have under 45 days left, and looks once a week. With 45 or less it does so every week |
| `UPLOADS_PER_HOUR`, `UPLOAD_BYTES_PER_DAY` | `60`, `200000000` | Per IP |

Push:

| Variable | Default | |
|---|---|---|
| `RELAY` | required | The one relay it watches, `wss://nostr.linky.fit` for the default app. It must carry the inboxes and chats of the app and show new gift wraps to anybody |
| `EXPO_ACCESS_TOKEN` | none | Only when the project at Expo asks for one ("enhanced push security"). It belongs to the operator, and anybody who has it can send pushes in the name of the app |
| `IPHONE_TEXT` | `off` | `on` lets an iPhone show "Something new in Vextr" for requests and chats, in the language of the app. Apple shows it also when the app was swiped away. When the app runs as well, its own notification comes on top |

A bad setting ends the process with one line that names it.

## Keys

All keys come from the seed with HKDF-SHA256 and distinct labels. VOPRF keys use `deriveKeyPair` and are named `<scheme>/<purpose>/<key id>`:

- `tel/discovery/1` and `nostr/discovery/1`, verifier only: the public discovery hash.
- `tel/circle/1`, directory only: one part of the secret of a contact circle.

The RSA keys of the report passes are the exception. The verifier makes one the first time somebody asks it something in a month (UTC), and keeps it in the database. When the database is lost, apps keep the old keys of this month and the two before, so new passes count only from the next month on. Nothing else happens.

The push service signs its pushes with a P-256 key from its seed. Browsers bind their push address to it, so with another seed they get nothing until the app has subscribed and registered again.

Each service has its own nostr key as its identity. Clients pin it together with the VOPRF keys. The verifier signs attestations with it. Key ids exist so that a key can be replaced later. There is no scheduled rotation.

Never use one seed for two services. A directory with the seed of the verifier would hold the discovery keys and could attest, so it refuses to start. Two directories with one seed count as one.

## Identifiers

`tel:+<digits>` (E.164) and `nostr:<64 lowercase hex>`. Anything that is not canonical is refused.

A phone must have exactly one spelling, or it gets several limits and several attestations, and a saved contact does not match the confirmed number. `packages/phone-numbers` decides which one, in the app and in the verifier, with the number plans of all countries from libphonenumber-js:

- A zero stays only where the plan has it, as in Italy. An extension is cut off.
- Argentine numbers always have the 9 of calls from abroad, Mexican ones never have the old 1. Palestinian mobile numbers always have +970, although +972 reaches them, too.
- A number that the plan does not know is refused. So is every number that is not mobile: landlines, toll-free, premium and shared cost numbers, and those without a country, such as satellite phones. Some countries, such as the United States, use the same numbers for landlines and mobile phones. These are accepted, and a landline gets no code.
- Contacts may also be landlines. A number without a calling code is read as one of the country of the confirmed number, or else of the device.

The app and the verifier should use the same version of the plans. A newer one can know more numbers. While a country moves to longer numbers, the plan can take the old and the new ones, and then a phone has two spellings for that time.

Discovery hash = hex(SHA-256(utf8("featherbook/v2\n" + verifier domain + "\n") || VOPRF(discovery key, utf8(identifier)))).

## API of the verifier and the directory

`GET /.well-known/featherbook.json` has the same format for both: version 3, domain, pubkey, api, attests, accepts, identifiers, sms countries (empty means all when `identifiers` has `tel`), oprf suite `ristretto255-SHA512` mode `voprf`, public keys by name, attestation lifetime and maximum age, max batch. A verifier has `attests: true`, only discovery keys, and `pass_keys`: `{"2027-01": "<modulus in base64>"}` for this month and up to two before. A directory has `attests: false`, no identifiers, only `tel/circle/1`, and the `relays` its operator suggests. The app never reads relays from a server it already uses, because whoever chooses the relays sees who reads what.

Everything else is `POST` with JSON under `/v1`, CORS `*`.

| Call | Where | Signed by | Body | Answer |
|---|---|---|---|---|
| `/challenge` | both | | none | `{challenge, expires_at}` |
| `/evaluate` | both | the attested key | `{scheme, blinded, attestation}` | `{evaluated, proof, remaining}` |
| `/verify` | verifier | `tel:` the key, `nostr:` the npub | `{identifier, key}` | `tel:` `{session, expires_at}`, `nostr:` `{attestation}` |
| `/confirm` | verifier | | `{session, code}` | `{attestation}` |
| `/renew` | verifier | the attested key | `{identifier, attestation}` | `{attestation}` |
| `/pass` | verifier | the attested key, `tel` only | `{month, blinded, attestation}` | `{signed}` |

**Signed requests** follow [NIP-98](https://github.com/nostr-protocol/nips/blob/master/98.md): the header `Authorization: Nostr <base64>` holds an event of kind 27235 with empty content and these tags:

| Tag | Value |
|---|---|
| `u` | `https://<DOMAIN>/v1/<call>`, also while a test server listens elsewhere |
| `method` | `POST` |
| `payload` | Hex SHA-256 of the body, byte for byte. NIP-98 leaves it open, here it is required |
| `challenge` | Our addition. From `/challenge`, works once and for 5 minutes. The push service does not use it |

The client sets `created_at` to the time of the server, which is `expires_at` of the challenge minus 5 minutes. So a phone with a wrong clock can still confirm its number, and the app can ask for the automatic date and time. A `created_at` that is wrong by more than 10 minutes is refused with `wrong_clock`.

- `/verify` attests one `key`. For `nostr:` the npub signs, and through `payload` it names the key. The npub itself is only attested when it is that key.
- A session is authenticated encryption over identifier, key, provider reference and expiry. It lives 10 minutes and allows 5 attempts. Until it ends, `/confirm` with the same session and the right code gives the same answer again, for an app that lost the connection before the first one arrived. That answer is kept in memory only, so a restart of the verifier forgets it.
- An attestation is an event of kind 1599 with `p`, `hash`, `domain`, `scheme`, `verified_at` and `expiration`. All its times are the start of a day in UTC, so that nobody can compare them with the times at which codes were sent. When the identifier was already verified that day, `verified_at` is one second more than last time, and `created_at` is never before it. It is valid for one year, and never longer than two years after `verified_at`.
- `/renew` copies `verified_at`. After two years the person has to verify again.
- **The newest verification wins.** Each server remembers the newest `verified_at` of every identifier it sees and refuses older attestations with `invalid_attestation`. So a former holder of a phone number can neither renew nor look up once the next one has verified it. The verifier knows at once, a directory from the first lookup of the new holder, even when that is refused with `quota_exceeded`.
- Refused as well: a `verified_at` in the future or over two years old, and an `expiration` over a year ahead. The clocks of two servers may differ by an hour.
- `/evaluate` takes up to 100 elements. Phone lookups need an attestation with the scheme `tel`. A verifier accepts its own attestations only, a directory those of the verifiers in `ACCEPTS`. Each server has at most one key per scheme, so a request does not name it. The verifier answers with a discovery key, the directory with its circle key, and for a scheme without a key with `invalid_request`.
- `/pass` is the blind signature of RFC 9474, RSABSSA-SHA384-PSSZERO-Deterministic, 2048 bits, exponent 65537. `blinded` and `signed` are 256 bytes. `month` must be the current one, otherwise the answer is `invalid_request`. A number gets one signature a month: the same request gets the same answer again, for another device or after a lost answer, and another request gets `quota_exceeded` until the next month. Apps from before `/pass` still work. With a verifier that does not have it, reports count for nobody else.
- The answer holds the evaluated elements and one batch proof. One element costs one unit. The same body again within an hour, signed again, is free, so a lost answer costs nothing.
- Group elements, proofs, public keys and passes are standard base64 with padding.
- Errors are `{error, message}`. Messages are for developers, the app writes its own. `quota_exceeded` adds `remaining`. Every 429 has `Retry-After`, except `too_many_attempts`, which needs a new code.

| Error | Status | Meaning |
|---|---|---|
| `unauthorized` | 401 | The signature is missing, wrong, or for another request |
| `wrong_clock` | 401 | The signature is dated wrong, because the clock of the client is |
| `invalid_challenge` | 401 | The challenge is unknown, expired or used. Sign again |
| `invalid_attestation` | 403 | Expired, not from an accepted verifier, or the identifier was verified again since. Verify again |
| `invalid_identifier`, `unsupported_identifier`, `country_not_supported` | 400 | This identifier cannot be verified here. For a phone number `invalid_identifier` means that it is not mobile, does not exist or has another spelling |
| `invalid_code`, `session_expired` | 400 | Try another code, or ask for a new one |
| `too_many_attempts` | 429 | Five wrong codes. Ask for a new one |
| `too_many_codes` | 429 | This number got its codes for now. Somebody else may have asked for them |
| `rate_limited` | 429 | This IP asks too often, or the server is busy |
| `sms_daily_limit` | 429 | The verifier sent all its messages for today, or all for this calling code |
| `sms_unavailable` | 503 | The SMS provider does not work |
| `quota_exceeded` | 429 | No lookups left. From `/pass`: this number got its pass in another account this month |
| `verifier_daily_limit` | 429 | The verifier brought too many new numbers today |
| `invalid_request`, `not_found`, `method_not_allowed`, `too_large` | 400, 404, 405, 413 | A bug in the client |
| `too_slow` | 408 | The body did not arrive in time |
| `internal_error` | 500 | A bug in the server |

## Media

BUD-01, BUD-11 authorization, BUD-12 delete, BUD-13 `PUT /<sha256>`. The older `PUT /upload` is not offered. Only `application/octet-stream` with a `Content-Length`, because clients upload ciphertext and this should not become a public image host. Uploads are hashed while they stream to disk and then renamed, so no partial file stays. Only the first uploader can delete a blob. There are no list, mirror or media endpoints, and no range requests, because an encrypted photo is only useful as a whole. `HEAD` tells the size, `GET` does not.

Tokens must not come from the future, not even by a second, as BUD-11 says. For those and for expired ones the answer is `wrong_clock`. There is no challenge that tells the time, so the app uses the time of the verifier, which it asks at every start. The client dates tokens one minute back, because other servers take nothing older than two minutes, and lets them expire 10 minutes ahead.

**Delete a photo as the operator**, when somebody sends you its address `https://<DOMAIN>/<sha256>.bin`:

```sh
sudo truncate -c -s 0 /var/lib/vextr-media/blobs/<sha256>
```

The photo is gone at once, without a restart. Its empty file stays on purpose: the app of the author finds the address in use, and another upload of the same file only moves the expiry. The address is free again when nobody has uploaded the file for 90 days, or earlier when the disk is full. The same photo encrypted again is another file with another address. Copies on other servers are not touched.

## Push

The service reads every new gift wrap from `RELAY`. When one is for a registered key, it posts a letter to the push address of that phone or browser, at the server of ntfy, Mozilla, Google or Apple. The apps for phones can also be woken by Google or Apple through [Expo](https://docs.expo.dev/push-notifications/overview/). The phone wakes up, reads its relays and writes the notification itself. Senders do nothing and do not know the service, so an operator can be replaced at any time.

It asks the relay for all wraps, so the relay does not learn who uses push. If the relay is away for a minute or answers something else than wraps, the log says `{"alert":"relay_away"}`, and `{"alert":"relay_refuses"}` when it wants a login. The service keeps trying. There is no push in the meantime, and nothing is sent later for what it missed.

`POST /v1/wakes` with `{url, letter}` asks for pushes for the key that signs the request:

- `url` is `https` with a domain name, up to 1,000 characters, without a port, a user, an IP address or a part after `#`. Or it is `expo:<token>/<name>`, see below.
- `letter` is the base64 of 1 to 512 bytes, which are posted unchanged. The app seals it for itself by RFC 8291 (`sealLetter` in `packages/service-client`), so neither this service nor the push server can read it. A phone seals the word `wake`. A page seals the fixed text that its worker shows, because a worker cannot read relays, and browsers want a notification for every push.
- `now: true` also posts the letter at once, or after the rest of the address. The app uses it to try whether a phone wakes through Expo.
- `letter: null` ends it for this key and address. The answer is then `{}`.
- Otherwise the answer is `{expires_at}`, the start of the day plus 15 days. The app registers again every few days.
- The request is signed as above, **without** `challenge`, because repeating it changes nothing. `created_at` should be the time of the verifier, which the app knows.
- Errors: `unauthorized`, `wrong_clock`, `invalid_request`, `rate_limited`, and `insufficient_storage` (507) when all places are taken.

`GET /v1/vapid` answers `{public_key}` in base64url. A browser needs it as `applicationServerKey`, and has to subscribe again when it is no longer the one in `subscription.options`.

A push is a `POST` with `Content-Encoding: aes128gcm`, `TTL: 86400`, `Topic: wake`, `Urgency: high`, and signed as in RFC 8292 (VAPID) with `sub` `https://vextr.app`. Every address gets the signature. Apple and Google refuse a push without it, ntfy and Mozilla take both. After 404 or 410 the address is deleted. After any other failure the push is not repeated, because the app also looks by itself. The log counts the answers, such as `"push 201"`. Many `push 429` mean that a push server limits us: ntfy.sh allows 60 requests in 5 minutes.

**Google and Apple, through Expo.** For `expo:<token>/<name>` the token is one that Expo made, such as `ExponentPushToken[…]`, and the name is random. The phone made it for one of its channels (PROTOCOL.md section 9). Here `letter` is the base64 of one of these words, and the service writes the push itself, so nobody can use it to send a text of their own:

| Word | What goes to `https://exp.host/--/api/v2/push/send` |
|---|---|
| `android` | `{to, data: {wake: <name>}, ttl: 86400, priority: "high"}` |
| `ios` | `{to, data: {wake: <name>}, ttl: 86400, priority: "normal", contentAvailable: true}` |
| `ios:en`, `ios:cs`, `ios:sk` | The same. With `IPHONE_TEXT=on` also the fixed text as `title`, `collapseId: "chats"` and `priority: "high"` |

`DeviceNotRegistered` in the answer deletes the address. The log counts `"push ok"`, the errors that Expo names, such as `"push DeviceNotRegistered"`, and the status when Expo took nothing. We do not ask for receipts. So wrong credentials for Google or Apple do not show in the log, only on the page of the project at Expo. Registrations end after 15 days, and nothing else uses them.

**Strangers choose where the service connects to.** So it only connects to port 443, and only to public IP addresses. It checks the addresses that a name leads to and connects to exactly these. It follows no redirects, does not read answers and tells nobody how a push went. After 5 seconds it gives up.

## Limits

- **SMS**: counted before the provider is called, in SQLite and in one transaction, so restarts and parallel requests cannot get around it. A failed call counts as well.
- **SMS pumping**: some people request codes for expensive numbers, because they get a part of the price. Numbers that cost extra by their plan are refused, but a mobile network can be expensive, too. `SMS_PER_DAY` caps the bill, and `SMS_PER_COUNTRY_DAY` keeps one calling code from using up the day of everybody else. When it is reached, the log says `{"alert":"sms_country_limit +<code>"}`. It does not stop somebody who asks for numbers in several countries. Limits per country at the SMS provider help as well.
- **Anyone can block a chosen number for a while**: three requests stop its codes for an hour, five for a day. A limit per number has this price, and without one anybody could flood a phone with messages. `too_many_codes` has its own name, so that the app can say it. Nobody loses a verified number this way.
- **npubs**: making one costs nothing, and each comes with its own lookups. So one IP brings 20 new ones per day. That slows down somebody who wants to know which npubs use Vextr, and does not stop them.
- **Lookups** per verified identifier: 1001 to start, for the own number and 1000 contacts, then 250 more each week, never more than 1001 unused. Verifying the same number again fills it up, at most once in 30 days. The quota belongs to the number, so a new holder can find it used by the former one, but not for longer than that.
- **New numbers** per verifier and directory: see below.
- At most 2 batches are computed at once and up to 20 wait. Batches yield, so that one cannot block the process.
- **Open connections**: a JSON body has 10 seconds to arrive, an upload 10 seconds and one more for every 25 kB. 12 uploads run at once, 3 per IP, and 100 downloads, 10 per IP. The rest get 429. Bodies of JSON have at most 16 kB.
- **Ten networks can block photo downloads** for as long as they keep reading slowly or start again. One IPv6 /48 has 256 of them. Only downloads that make no progress for a minute are ended. A minimum speed would not stop it, and it would cost memory: Bun keeps a slow connection open for up to a minute after its download is cut off.
- **Pushes** to one address: at once, then the address rests for 20 seconds, or 100 times as long as its server took to answer if that is longer. At Expo it is always 20 seconds, because no stranger chooses that server. What comes in between gets one more at the end. 300 in 24 hours, 100 of them for one key. 100 are sent at the same time and 1,000 wait. Because of the rest, an address whose server is slow or silent takes at most 1% of one of these 100 places, so somebody needs about 10,000 such addresses to hold up everybody, ten days of registrations from one IP.
- **Push registrations**: 1,000 per IP in 24 hours, 5 addresses per key (the oldest goes), and 200,000 in total. When these are taken, the log says `{"alert":"no_places_left"}`, and only those who have a place can renew it.
- **Anybody can wake a phone whose key they know**, with junk on the relay: up to 100 times a day for each key, after which real messages to that key bring no push until the next day. `D` keys are public. All readers of an offer know its `O`, and whoever watches an open relay sees which chat keys get messages. Junk for one chat leaves pushes for the others, but junk for three of them uses up all 300, because the chats share one address. Then only the check that the phone makes by itself is left. Android also slows down our jobs when there are many.
- `X-Forwarded-For` counts only from loopback and only its last hop. IPv6 is limited by /56, which is what one home gets. So each service must sit behind a proxy on the same machine.
- Limits per IP start again at midnight UTC, because the salt of their hashes changes then.
- Services on one machine are not fully protected from each other. A hacked photo server can pretend to be any IP and so get past the limits per IP, and it could take over the port of a service that is down. Totals such as `SMS_PER_DAY` still hold. A verifier with real users should have its own machine.

### New numbers per verifier

A dishonest or hacked verifier can sign attestations for numbers it made up. Each comes with its own lookups, and with enough of them it could look up every number there is at both directories, and so compute every circle. So a directory counts how many numbers it has **never seen before** one verifier vouches for, 50 in 24 hours by default. Past that it answers `verifier_daily_limit` (429) with `Retry-After`, and the log says `{"alert":"verifier_daily_limit <verifier domain>"}`. People the directory has seen are not affected. A number is remembered as a keyed hash until two years after its last verification. Hashes copied from another verifier count as new.

A verifier that stays just below the limit causes no alert. The totals in the log show how many numbers it brings, as `"new_number <verifier domain>"`. Compare them with the number of new users you expect.

What it stops: looking up millions of numbers within days. A break-in that tries this shows up as an alert. An operator who did not expect it should call the operator of the verifier, or remove the verifier from `ACCEPTS`.

What it does not stop:

- 50 made-up numbers have 50,000 lookups on the first day. That is enough for everyone in a chosen person's address book, or for a small town.
- The verifier can keep the made-up numbers known, and they get new lookups all the time, so a patient verifier gets everything in the end. With 50 per day it has about 2 million lookups after 30 days, 15 million after 90 and 58 million after 180. There are about 50 million possible Czech mobile numbers. A limit of 100 doubles these figures. The limit buys time to look at the log, not safety.
- A verifier can also sign new keys for real numbers that the directory knows, and use the lookups of these people. Neither they nor the directory can tell, unless nothing is left and their own lookups fail with `quota_exceeded`.
- The directory cannot tell a made-up number from a real one. It only sees hashes. It sees how many there are, not whom they ask for.
- After a break-in, attestations signed with the stolen key stay valid until the directories stop accepting that key. A new key means that everybody verifies again.
- A full day also stops real new users until places are free again. Raise the limit for a while when you start to accept a verifier that already has many users: they are all new to you.

Closing this for good would need a second party that checks numbers, which means a second code. We decided against that. **Whoever sends the only SMS must be trusted not to invent numbers.** PROTOCOL.md section 8 lists what follows from this.

## What may be stored

Counters under keyed hashes (a daily random salt for IPs, a key from the seed for numbers), lookup quotas and the day of the last verification under a keyed hash of the attestation's hash, used challenge ids until they expire, finished sessions and answered batches, for each month a number asked for its pass the hash of that request under a keyed hash of the attestation's hash, and blobs with a keyed hash of their uploader. Expired rows are overwritten every ten minutes. What belongs to the passes of a month goes when the third month after it begins. Never a number, an npub, an IP, a discovery hash, or a link between identifier and key, on disk or in logs. Logs hold totals per minute and alerts, both without personal data.

The push service is the only exception. It keeps app keys, each with a push address and a sealed letter, for up to 15 days, because that is its job. It stores the keys as keyed hashes and encrypts the addresses, both with keys from the seed, rounds the end to a day and stores no IP address. So a stolen database without the seed shows how many registrations there are and which share an address, but no key and no address. The names keep the addresses at Expo apart in the same way. With the seed it shows both, and then more than the app wants: it gives each `D` key an address of its own and one more to all chats, but Mozilla writes into its addresses in which second they were made, and all those of one phone are made together. A browser has a single address, and only its chats are here. All addresses of a phone that Google or Apple wakes hold the same token.

There is nothing to back up except the seeds.

What an operator can still do with the seed: the verifier sees the numbers it verifies while that happens and can attest a wrong key. It can also compute the discovery hash of every possible number within hours and compare them with the public discovery events. That gives it the phone numbers of all users and the app key of each. A directory can compute its part of any circle, and sees with every lookup an IP, the time, an app key, the hash of that person's number and how many contacts were asked for. The verifier sees the same, and knows the number behind the hash. A directory can learn whose hash that is by looking the number up at the verifier like any user. Both can find out which IPs their current counters belong to by trying them all, and the verifier can do the same with numbers.

The operator of the push service sees which address belongs to which key, when something arrives for it, and the IP address at registration. From IP address and time they can guess that several addresses are one phone, and with Google or Apple they know it. When two people both use push, they can tell that two chat keys write to each other. The operator of the relay sees the same today, but here somebody keeps the list for two weeks. So a different operator than that of the verifier is better, because together they know the phone number behind a `D` key. The push server, such as Mozilla or Apple, learns the IP address of the phone, that it has Vextr and when it is woken. With Google or Apple, Expo learns this, too.

## Memory

The deploy files fit a verifier, two directories, media, push and Caddy on a 512 MB server:

| | `MemoryHigh` | `MemoryMax` |
|---|---|---|
| Verifier | 85 MB | 120 MB |
| Directory, each | 75 MB | 110 MB |
| Media | 90 MB | 130 MB |
| Push | 60 MB | 90 MB |

Together they are pushed back from 385 MB, and the rest is for the system and Caddy. `MemoryMax` only ends a process that went wrong, so the sum may be higher than the machine. If the machine runs out anyway, media goes first: photos can wait, but lookups need every directory. Hosting is described in [deploy/README.md](../deploy/README.md).

`GET /health` answers `{"status":"ok","domain":"<DOMAIN>"}`. SIGTERM lets running requests finish.
