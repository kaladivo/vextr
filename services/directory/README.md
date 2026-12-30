# Directory

Holds one contact circle key and answers blind lookups with it, for people attested by a verifier in `ACCEPTS`. It never sees a phone number, sends no SMS and cannot attest. An app combines the answers of two or more directories, which should be run by different people.

```sh
openssl rand -hex 32 > /tmp/directory.seed
STATE_DIRECTORY=/tmp/directory SEED_FILE=/tmp/directory.seed DOMAIN=127.0.0.1 PORT=3001 \
  ACCEPTS=localhost=<pubkey of the verifier> bun start
```

Each verifier may bring 50 new numbers per day (`NEW_NUMBERS_PER_DAY`). The log counts them as `new_number` and says `verifier_daily_limit` when a verifier wants more. Find out why before you raise it.

Settings, API and limits: [docs/SERVICES.md](../../docs/SERVICES.md). Hosting: [deploy/README.md](../../deploy/README.md).
