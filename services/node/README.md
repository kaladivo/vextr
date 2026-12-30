# vextr-node

The server side of Vextr, small enough for a 512 MB machine: a **contact directory** and a **media server** in one codebase. Each process runs the roles its settings name. The deploy files run them as separate services, so an upload never reaches the process that holds the directory's keys and the SMS token. The app works with any number of them, run by anyone.

- The directory checks that someone controls a phone number or an npub, and signs an *attestation* for their app key. It also answers contact lookups without seeing which contact is looked up (RFC 9497 VOPRF).
- The media server is a [Blossom](https://github.com/hzrd149/blossom) server for encrypted blobs. They expire after 90 days.

## Run it locally

```sh
bun install
openssl rand -hex 32 > /tmp/vextr.seed
STATE_DIRECTORY=/tmp/vextr SEED_FILE=/tmp/vextr.seed ATTESTS=true OTP_PROVIDER=fake \
  DIRECTORY_DOMAIN=localhost bun start
curl localhost:3000/.well-known/featherbook.json
```

The `fake` provider sends nothing and accepts the code `000000`. It refuses to start with `NODE_ENV=production`.

`bun run test`, `bun run typecheck` and `bun run build` do what they say. The build is one file, `dist/server.js`.

## Configuration

Requests are routed by their `Host` header, so each feature needs its own domain. A feature without a domain is off.

| Variable | Default | |
|---|---|---|
| `STATE_DIRECTORY` | required | Database and blobs. systemd sets it. |
| `SEED_FILE` | required | 32 bytes as hex. All keys come from it. |
| `HOST`, `PORT` | `127.0.0.1`, `3000` | |
| `DIRECTORY_DOMAIN` | off | Domain of the directory |
| `MEDIA_DOMAIN` | off | Domain of the media server |
| `ATTESTS` | `false` | `true`: verify identifiers. `false`: only answer lookups |
| `ACCEPTS` | | `domain=pubkey,...` of other directories whose attestations allow lookups here |
| `OTP_PROVIDER` | | `prelude`, `fake`, or empty to verify npubs only |
| `PRELUDE_API_TOKEN` | | |
| `SMS_COUNTRIES` | `+420,+421` | Calling codes. `+1` includes expensive Caribbean numbers |
| `DISCOVERY_RELAYS`, `OFFER_RELAYS` | | Relays to recommend to clients for first contact and for offers |
| `SMS_PER_NUMBER_HOUR`, `SMS_PER_NUMBER_DAY` | `3`, `5` | |
| `SMS_PER_IP_HOUR`, `SMS_PER_IP_DAY` | `5`, `10` | |
| `SMS_PER_DAY` | `40` | For the whole directory. This caps your bill, but a few people with several IPs and numbers can use it up, and then nobody can verify a phone until messages from 24 hours ago stop counting. The log then says `sms_daily_limit` |
| `LOOKUP_QUOTA`, `LOOKUPS_PER_WEEK` | `1000`, `250` | Per verified identifier: starting amount and cap, weekly refill. Verifying again restores the full amount, at most once in 30 days |
| `CONCURRENT_BATCHES` | `2` | Lookup batches computed at once. 20 more wait in line |
| `REQUESTS_PER_MINUTE` | `60` | Per IP, every request that is not a read |
| `MEDIA_MAX_BLOB_BYTES`, `MEDIA_MAX_TOTAL_BYTES` | `5000000`, `4000000000` | When full, the oldest blobs go first |
| `MEDIA_MIN_FREE_BYTES` | `200000000` | Kept free on the disk for the database. Below it the oldest blobs go, too, and the log says `disk_low` |
| `MEDIA_LIFETIME_DAYS` | `90` | |
| `UPLOADS_PER_HOUR`, `UPLOAD_BYTES_PER_DAY` | `60`, `200000000` | Per IP |

## Host it

You need a machine with Bun 1.4.5 at `/usr/local/bin/bun`, [Caddy](https://caddyserver.com/docs/install), and a DNS name for each feature.

1. Make a seed on your own computer, store it in a password manager, and copy it over once:

   ```sh
   openssl rand -hex 32 | ssh root@HOST 'mkdir -p /etc/vextr && umask 077 && cat > /etc/vextr/node.seed'
   ```

   Never reuse a seed for a second directory. If the seed is lost, every user has to verify and look up contacts again. If it leaks, others can sign attestations and compute lookups in your name.
2. Copy `deploy/node.env.example` to `/etc/vextr/node.env` (mode 600) and fill it in.
3. Merge `deploy/Caddyfile.example` into `/etc/caddy/Caddyfile` and reload Caddy.
4. For photos, make `/etc/vextr/media.seed` the same way with its own seed, and copy `deploy/media.env.example` to `/etc/vextr/media.env`. Leave this out if you only want a directory.
5. Run `deploy/deploy.sh root@HOST vextr-node vextr-media`. Run it again for every update. It goes back to the previous version if the new one does not start.

The server must sit behind a proxy on the same machine: it believes `X-Forwarded-For` only from loopback.

### Why verification and lookup are one service

- The hash in an attestation and the answers to lookups come from the same secret key. Two services would have to share it, or call each other for every verification.
- Today directory 2 trusts the verification of directory 1. The planned fix is that every directory verifies numbers itself, so each one needs both parts anyway.

A directory without verification is only a setting, `ATTESTS=false`.

### A second directory

Contact circles combine the secrets of two directories, so that neither operator can read them alone. That only helps when two different people run them. The second one needs no SMS provider: `ATTESTS=false`, and `ACCEPTS` naming the first one with the `pubkey` from its `/.well-known/featherbook.json`. `vextr-node2` runs such a directory next to the first one for demonstration, from `/etc/vextr/node2.env` and `/etc/vextr/node2.seed`.

`ACCEPTS` is trust: an accepted directory can mint any number of attestations, and each comes with a full lookup quota.

## What it stores

Counters and lookup quotas under keyed hashes, ids of used challenges, finished sessions and answered batches, and blobs with a keyed hash of their uploader. Expired rows are deleted every ten minutes. It never stores or logs a phone number, an npub, an IP address, or which key belongs to which identifier. Logs hold totals per minute and alerts such as `prelude_402_insufficient_balance`.

There is nothing to back up except the seed.

What an operator can still do: see the phone numbers being verified while that happens, compute the lookup result for any number with the seed, find out which IPs and numbers the current counters belong to by trying them all with the seed, and attest a wrong key. The SMS provider sees every number too.

## API

`GET /.well-known/featherbook.json` describes the directory. All other calls are `POST` with JSON, under `/v1`. Signed requests are nostr events of kind 22299 with the tags `challenge` and `domain`. A challenge works once.

| Call | Body | Answer |
|---|---|---|
| `/challenge` | none | `{challenge, expires_at}` |
| `/verify` | `{identifier, challenges}` | `tel:` `{session, expires_at}`, `nostr:` `{attestations}` |
| `/confirm` | `{session, code}` | `{attestations}` |
| `/renew` | `{identifier, attestation, challenge}` | `{attestations}` |
| `/evaluate` | `{scheme, purposes, blinded, attestation, auth}` | `{results: {<purpose>: {key, evaluated, proof}}, remaining}` |

- `/verify` and `/renew` events carry `["i", identifier]`. All events of one `/verify` answer the same challenge, at most 5 events. For `nostr:`, the npub's own event names every key to attest in a `p` tag, and each of these keys signs an event, too.
- The `/evaluate` event carries `["payload", hash]`: the hex SHA-256 of `{blinded, purposes, scheme}` as canonical JSON (RFC 8785: sorted keys, no whitespace).
- Group elements, proofs and public keys are standard base64 with padding.
- Purposes are `discovery` and `circle`. Discovery hash: `SHA-256("featherbook/v2\n" + domain + "\n" || VOPRF output)`.
- Sending the same `scheme`, `purposes` and `blinded` again within an hour, with a new challenge, costs no quota. A client that lost the answer should do that.
- Errors are `{error, message}`. `quota_exceeded` adds `remaining`. Every 429 has `Retry-After`.

The media server implements `GET`, `HEAD`, `PUT`, `DELETE` and `OPTIONS` on `/<sha256>`, and `PUT /upload` (BUD-01, 02, 11, 12, 13). Uploads must be `application/octet-stream` with a `Content-Length`. The server takes 12 uploads at once, 6 per IP, and answers 429 to the rest. Only the first uploader can delete a blob.

## Client

`@vextr/node/client` runs in browsers and React Native. It needs `crypto.getRandomValues`, `fetch`, `atob` and `btoa`.

```ts
const directory = new DirectoryClient({ domain, pubkey, oprfKeys }); // pinned in the app
const { session } = await directory.verifyPhone("tel:+420601234567", [key]);
const [attestation] = await directory.confirm(session, code, [key.pubkey]);

const sources = [
  { directory, purposes: ["discovery", "circle"], attestation, key },
  { directory: directory2, purposes: ["circle"], attestation, key },
];
const lookup = lookUpContacts(sources, identifiers);
for await (const contacts of lookup) save(contacts);
```

If the loop throws, for example because the phone went offline, loop over the same `lookup` again. It continues where it stopped and pays nothing twice. A new `lookUpContacts` call pays for the unfinished chunk again.
