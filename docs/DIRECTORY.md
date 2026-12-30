# vextr-node: contact directory and media server

One Bun program. Features are switched on by config, so the same bundle runs as directory 1 (attests and evaluates), directory 2 (evaluates only), a media server, or any mix. SQLite for state. No framework, few dependencies: @noble/curves 2.5.2, @noble/hashes, @noble/ciphers, nostr-tools 2.27.0. Bun 1.4.5.

## Config (environment)
`PORT`, `HOST=127.0.0.1`, `STATE_DIRECTORY`, `SEED_FILE` (32 bytes hex; systemd credential), `DIRECTORY_DOMAIN`, `MEDIA_DOMAIN` (each optional, routing by Host header; that feature is off when unset), `ATTESTS=true|false`, `ACCEPTS` (comma list `domain=pubkey` of attesters whose attestations grant lookups; own domain is implied when it attests), `OTP_PROVIDER=prelude|fake`, `PRELUDE_API_TOKEN`, `SMS_COUNTRIES=+420,+421`, limits below, `RELAYS`.
`fake` accepts the code 000000, must refuse to start when NODE_ENV=production.
Fail at startup with a clear message on bad config.

## Keys
All from the seed with HKDF-SHA256 and distinct labels: nostr signing key, session encryption key, challenge MAC key, and VOPRF keys (`deriveKeyPair`) named `<scheme>/<purpose>/<key id>`:
- `tel/discovery/1`, `nostr/discovery/1` (attesters only): produce the public discovery hash.
- `tel/circle/1`: produces the secret for contact circles. The document lists recommended relays for discovery inboxes and for offers separately.
Key ids exist so a key can be replaced later. No scheduled rotation in v1.

## Identifiers
`tel:+<digits>` (E.164) and `nostr:<64 lowercase hex>`. Reject anything not canonical.
Discovery hash = hex(SHA-256(utf8("featherbook/v2\n" + domain + "\n") || VOPRF(discovery key, utf8(identifier)))).

## Endpoints (JSON, CORS *, base /v1)
- `GET /.well-known/featherbook.json`: version 2, domain, pubkey, api, attests, accepts, identifiers, sms countries, oprf suite `ristretto255-SHA512` mode `voprf`, public keys by name, attestation lifetime, max batch, relays.
- `POST /challenge`: stateless challenge, HMAC with expiry of 5 minutes.
- `POST /verify` `{identifier, challenges:[kind 22299 events]}`, 1 to 5 distinct keys. Each event: valid signature, fresh created_at, tags `challenge`, `i`, `domain` match.
  - `tel:`: check country and limits, send the code, return `{session, expires_at}`. The session is authenticated encryption over identifier, keys, provider ref and expiry. Never log or return the number in the clear. 6-digit code.
  - `nostr:`: no code. One of the challenge events must be signed by that npub and carry `["p", <key to attest>]` for each key, which must have signed their own challenge. Return attestations at once. The npub itself is not attested unless listed.
- `POST /confirm` `{session, code}`: attempts limited per session (5). Return one attestation per key.
- `POST /renew`: as in Feather Book v1, `verified_at` copied, refused beyond max_verified_age.
- `POST /evaluate` `{scheme, purposes, blinded:[base64], attestation, auth}`: up to 100 elements. `auth` is a kind 22299 event by the attested key with a fresh challenge, this domain, and `["payload", sha256 of the canonical JSON of {scheme,purposes,blinded}]`. The attestation must be valid, unexpired and signed by an accepted attester. `tel` lookups need an attestation for a `tel:` identifier: attestations carry `["scheme","tel"|"nostr"]`. Return per purpose: evaluated elements and one batch proof, plus remaining quota. One element costs one unit whatever the number of purposes.
Challenges are single use at `/verify` and `/evaluate`.
Attestation: kind 1599 as in Feather Book VERIFIER.md plus the scheme tag. Lifetime one year, max_verified_age two years.
Errors: `{error, message}` with the codes from VERIFIER.md plus `quota_exceeded`, `country_not_supported`, `sms_unavailable`, `sms_daily_limit`. Messages are for developers; the app writes its own copy.

## Limits (defaults, all configurable)
- SMS: per number 3 per hour and 5 per day; per IP 5 per hour and 10 per day; global 40 per day. Count BEFORE calling the provider, in SQLite, atomically, so restarts and parallel requests cannot get around it. A failed provider call still counts.
- Lookups per attested identifier hash: 1000 to start, then 250 more each week, capped at 1000 unused, so someone who lost everything can look up a large address book again within a month. A fresh SMS verification of the same number refills the quota, at most once in 30 days.
- Per IP: 60 requests per minute on every POST. At most 2 evaluate batches computed at once. Up to 20 more wait in line, others get 429 with Retry-After. Repeating the same batch within an hour is free, so a lost answer costs nothing. Yield between chunks so one batch cannot block the process.
- Behind Caddy: trust X-Forwarded-For only from loopback, last hop only. IPv6 is limited by /64.

## What may be stored
Only counters keyed by HMAC (daily random salt for IPs, a seed-derived key for numbers), quota by identifier hash, used challenge ids until expiry, and blobs. Expired rows are deleted. Never a number, an npub, an IP, or a link between identifier and key, on disk or in logs. Log only counts, status codes and error classes.

## Media (Blossom)
BUD-01, BUD-02 `PUT /upload`, BUD-11 auth, BUD-12 delete, BUD-13 `PUT /<sha256>`. Only `application/octet-stream`, since clients upload ciphertext and the server should not become a public image host. Max 5 MB, total 4 GB with oldest removed first, expiry 90 days after last upload of the same blob, `Sunset` header. Stream to disk, hash while streaming, atomic rename, no partial files left. Per IP 60 uploads per hour and 200 MB per day. 12 uploads at once, 6 per IP, and 100 downloads at once. The oldest blobs go early to keep 200 MB of disk free. No list, mirror or media endpoints.

## Also
`GET /health`. Graceful shutdown. Deploy script and systemd units for two instances: `vextr-node` (directory 1 + media, port 3000) and `vextr-node2` (directory 2, port 3001), separate DynamicUser, seed, and database. README for people who want to host their own.
