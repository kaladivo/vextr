# Vextr services

Three small servers. Each one runs alone, has its own seed and database, and can be hosted by anyone.

| Service | What it does | What it never has |
|---|---|---|
| `services/verifier` | Checks a phone number with one SMS code, or an npub with a signature, and signs an attestation for an app key. Renews attestations. Answers blind discovery lookups | A contact circle key |
| `services/directory` | Holds one contact circle key and answers blind circle lookups for people attested by a verifier it accepts. Two or more are run by different people, and the app combines their answers | A phone number, an npub, an SMS provider, a way to attest |
| `services/media` | Blossom server for encrypted photos | A key to open them |

A person confirms their number **once, with one code**. Every directory trusts the attestation that comes out of it.

The verifier also answers discovery lookups because the hash in an attestation and the discovery hash come from the same key, and it sees the numbers of users anyway. Two services would have to share that key.

Shared code: `packages/service-client` is the wire protocol and the client that the app uses. `packages/server-kit` is what the services have in common: HTTP, SQLite, limits, metrics, clock, config, start and stop, and blind lookups. Bun 1.4.5, no framework. Dependencies are @noble/curves, @noble/hashes and @noble/ciphers.

## Config (environment)

All services:

| Variable | Default | |
|---|---|---|
| `DOMAIN` | required | The one domain of this service. It is part of every signed request |
| `STATE_DIRECTORY` | required | Database and photos. systemd sets it |
| `SEED_FILE` | required | 32 bytes as hex. All keys come from it. A systemd credential |
| `HOST`, `PORT` | `127.0.0.1`, `3000` | |
| `REQUESTS_PER_MINUTE` | `60` | Per IP, every request that is not a read |

Verifier and directory:

| Variable | Default | |
|---|---|---|
| `DISCOVERY_RELAYS`, `OFFER_RELAYS` | none | Relays to recommend for first contact and for offers |
| `LOOKUP_QUOTA`, `LOOKUPS_PER_WEEK` | `1000`, `250` | Per verified identifier: starting amount and cap, weekly refill |
| `CONCURRENT_BATCHES` | `2` | Lookup batches computed at once. 20 more wait in line |

Verifier:

| Variable | Default | |
|---|---|---|
| `OTP_PROVIDER` | none | `prelude`, `fake`, or empty to verify npubs only (refused when a token is set). `fake` accepts the code 000000 and refuses to start with `NODE_ENV=production` |
| `PRELUDE_API_TOKEN` | | Required with `prelude` |
| `SMS_COUNTRIES` | `+420,+421` | Calling codes. `+1` includes expensive Caribbean numbers |
| `SMS_PER_NUMBER_HOUR`, `SMS_PER_NUMBER_DAY` | `3`, `5` | |
| `SMS_PER_IP_HOUR`, `SMS_PER_IP_DAY` | `5`, `10` | |
| `SMS_PER_DAY` | `40` | For everybody together. It caps the bill, but a few people with several IPs and numbers can use it up |

Directory:

| Variable | Default | |
|---|---|---|
| `ACCEPTS` | required | Comma list of `domain=pubkey`: the verifiers whose attestations allow lookups |
| `NEW_NUMBERS_PER_DAY` | `50` | Numbers never seen before that each verifier may vouch for in 24 hours. Keep it just above `SMS_PER_DAY` of the verifier |

Media:

| Variable | Default | |
|---|---|---|
| `MEDIA_MAX_BLOB_BYTES`, `MEDIA_MAX_TOTAL_BYTES` | `5000000`, `4000000000` | When full, the oldest blobs go first |
| `MEDIA_MIN_FREE_BYTES` | `200000000` | Kept free on the disk. Below it the oldest blobs go, too |
| `MEDIA_LIFETIME_DAYS` | `90` | After the last upload of the same blob |
| `UPLOADS_PER_HOUR`, `UPLOAD_BYTES_PER_DAY` | `60`, `200000000` | Per IP |

A bad setting ends the process with one line that names it.

## Keys

All keys come from the seed with HKDF-SHA256 and distinct labels. VOPRF keys use `deriveKeyPair` and are named `<scheme>/<purpose>/<key id>`:

- `tel/discovery/1` and `nostr/discovery/1`, verifier only: the public discovery hash.
- `tel/circle/1`, directory only: one part of the secret of a contact circle.

Each service has its own nostr key as its identity. Clients pin it together with the VOPRF keys. The verifier signs attestations with it. Key ids exist so that a key can be replaced later. There is no scheduled rotation.

Never use one seed for two services. A directory with the seed of the verifier would hold the discovery keys and could attest, so it refuses to start. Two directories with one seed count as one.

## Identifiers

`tel:+<digits>` (E.164) and `nostr:<64 lowercase hex>`. Anything that is not canonical is refused.
Discovery hash = hex(SHA-256(utf8("featherbook/v2\n" + verifier domain + "\n") || VOPRF(discovery key, utf8(identifier)))).

## API of the verifier and the directory

`GET /.well-known/featherbook.json` has the same format for both: version 2, domain, pubkey, api, attests, accepts, identifiers, sms countries, oprf suite `ristretto255-SHA512` mode `voprf`, public keys by name, attestation lifetime, max batch, relays. A client tells what a server offers from `attests` and from the names of the keys. A verifier has `attests: true` and only discovery keys. A directory has `attests: false`, no identifiers and only `tel/circle/1`.

Everything else is `POST` with JSON under `/v1`, CORS `*`. Signed requests are nostr events of kind 22299 with the tags `challenge` and `domain`. A challenge works once and for 5 minutes. The client signs with the time of the server, which it knows from `expires_at`, so a phone with a wrong clock can still confirm its number.

| Call | Where | Body | Answer |
|---|---|---|---|
| `/challenge` | both | none | `{challenge, expires_at}` |
| `/evaluate` | both | `{scheme, purposes, blinded, attestation, auth}` | `{results: {<purpose>: {key, evaluated, proof}}, remaining}` |
| `/verify` | verifier | `{identifier, challenges}` | `tel:` `{session, expires_at}`, `nostr:` `{attestations}` |
| `/confirm` | verifier | `{session, code}` | `{attestations}` |
| `/renew` | verifier | `{identifier, attestation, challenge}` | `{attestations}` |

- `/verify` takes 1 to 5 distinct keys. Each signs the same challenge with `["i", identifier]`. For `nostr:` the npub signs, too, and names every key to attest in a `p` tag. The npub itself is not attested unless it is listed.
- A session is authenticated encryption over identifier, keys, provider reference and expiry. It lives 10 minutes and allows 5 attempts. Until it ends, `/confirm` with the same session and the right code gives the same answer again, for an app that lost the connection before the first one arrived. That answer is kept in memory only, so a restart of the verifier forgets it.
- `/renew` copies `verified_at` and is refused two years after it.
- An attestation is an event of kind 1599 with `p`, `hash`, `domain`, `scheme`, `verified_at` and `expiration`. It is valid for one year.
- `/evaluate` takes up to 100 elements. `auth` is signed by the attested key and carries `["payload", hash]`, the hex SHA-256 of `{blinded, purposes, scheme}` as canonical JSON (RFC 8785). Phone lookups need an attestation with the scheme `tel`. A verifier accepts its own attestations only, a directory those of the verifiers in `ACCEPTS`. A purpose without a key here is an `invalid_request`: the verifier refuses `circle`, the directory refuses `discovery`.
- The answer holds the evaluated elements and one batch proof. One element costs one unit. The same batch again within an hour, with a new challenge, is free, so a lost answer costs nothing.
- Group elements, proofs and public keys are standard base64 with padding.
- Errors are `{error, message}`. Messages are for developers, the app writes its own. `quota_exceeded` adds `remaining`. Every 429 has `Retry-After`, except `too_many_attempts`, which needs a new code.

## Media

BUD-01, BUD-02 `PUT /upload`, BUD-11 authorization, BUD-12 delete, BUD-13 `PUT /<sha256>`. Only `application/octet-stream` with a `Content-Length`, because clients upload ciphertext and this should not become a public image host. Uploads are hashed while they stream to disk and then renamed, so no partial file stays. 12 uploads at once, 6 per IP, and 100 downloads at once. The rest get 429. Only the first uploader can delete a blob. There are no list, mirror or media endpoints.

## Limits

- **SMS**: counted before the provider is called, in SQLite and in one transaction, so restarts and parallel requests cannot get around it. A failed call counts as well.
- **Lookups** per verified identifier: 1000 to start, then 250 more each week, never more than 1000 unused. Verifying the same number again fills it up, at most once in 30 days.
- **New numbers** per verifier and directory: see below.
- At most 2 batches are computed at once and up to 20 wait. Batches yield, so that one cannot block the process.
- `X-Forwarded-For` counts only from loopback and only its last hop. IPv6 is limited by /64. So each service must sit behind a proxy on the same machine.
- Services on one machine are not fully protected from each other. A hacked photo server can pretend to be any IP and so get past the limits per IP, and it could take over the port of a service that is down. Totals such as `SMS_PER_DAY` still hold. A verifier with real users should have its own machine.

### New numbers per verifier

A dishonest or hacked verifier can sign attestations for numbers it made up. Each comes with its own lookups, and with enough of them it could look up every number there is at both directories, and so compute every circle. So a directory counts how many numbers it has **never seen before** one verifier vouches for, 50 in 24 hours by default. Past that it answers `verifier_daily_limit` (429) with `Retry-After`, and the log says `{"alert":"verifier_daily_limit <verifier domain>"}`. People the directory has seen are not affected. A number is remembered as a keyed hash until it stayed away for one to two years. Hashes copied from another verifier count as new.

A verifier that stays just below the limit causes no alert. The totals in the log show how many numbers it brings, as `"new_number <verifier domain>"`. Compare them with the number of new users you expect.

What it stops: looking up millions of numbers within days. A break-in that tries this shows up as an alert. An operator who did not expect it should call the operator of the verifier, or remove the verifier from `ACCEPTS`.

What it does not stop:

- 50 made-up numbers have 50,000 lookups on the first day. That is enough for everyone in a chosen person's address book, or for a small town.
- The made-up numbers stay known and get new lookups all the time, so a patient verifier gets everything in the end. With 50 per day it has about 2 million lookups after 30 days, 15 million after 90 and 58 million after 180. There are about 50 million possible Czech mobile numbers. A limit of 100 doubles these figures. The limit buys time to look at the log, not safety.
- A verifier can also sign new keys for real numbers that the directory knows, and use the lookups of these people. Neither they nor the directory can tell, unless nothing is left and their own lookups fail with `quota_exceeded`.
- The directory cannot tell a made-up number from a real one. It only sees hashes. It sees how many there are, not whom they ask for.
- After a break-in, attestations signed with the stolen key stay valid until the directories stop accepting that key. A new key means that everybody verifies again.
- A full day also stops real new users until places are free again. Raise the limit for a while when you start to accept a verifier that already has many users: they are all new to you.

Closing this for good would need a second party that checks numbers, which means a second code. We decided against that. **Whoever sends the only SMS must be trusted not to invent numbers.** PROTOCOL.md section 8 lists what follows from this.

## What may be stored

Counters under keyed hashes (a daily random salt for IPs, a key from the seed for numbers), lookup quotas and known numbers under a keyed hash of the attestation's hash, used challenge ids until they expire, finished sessions and answered batches, and blobs with a keyed hash of their uploader. Expired rows are overwritten every ten minutes. Never a number, an npub, an IP, a discovery hash, or a link between identifier and key, on disk or in logs. Logs hold totals per minute and alerts, both without personal data.

There is nothing to back up except the seeds.

What an operator can still do with the seed: the verifier sees the numbers it verifies while that happens and can attest a wrong key. It can also compute the discovery hash of every possible number within hours and compare them with the public discovery events. That gives it the phone numbers of all users and the app key of each. A directory can compute its part of any circle, and sees with every lookup an IP, an app key, the hash of that person's number and how many contacts were asked for. It can learn whose hash that is by looking the number up at the verifier like any user. Both can find out which IPs their current counters belong to by trying them all, and the verifier can do the same with numbers.

## Memory

The deploy files fit a verifier, two directories, media and Caddy on one server with 458 MB:

| | `MemoryHigh` | `MemoryMax` |
|---|---|---|
| Verifier | 85 MB | 120 MB |
| Directory, each | 75 MB | 110 MB |
| Media | 90 MB | 130 MB |

Together they are pushed back from 325 MB, which leaves about 130 MB for the system and Caddy. `MemoryMax` only ends a process that went wrong, so the sum may be higher than the machine. If the machine runs out anyway, media goes first: photos can wait, but lookups need every directory. Hosting is described in [deploy/README.md](../deploy/README.md).

`GET /health` answers `{"status":"ok","domain":"<DOMAIN>"}`. SIGTERM lets running requests finish.
