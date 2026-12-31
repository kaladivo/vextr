# Verifier

Checks once that someone controls a phone number (one SMS code) or an npub (a signature), and signs an attestation for their app key. All directories trust it. It also answers blind discovery lookups, and signs one report pass a month for each number without seeing it. It has no contact circle key.

```sh
openssl rand -hex 32 > /tmp/verifier.seed
STATE_DIRECTORY=/tmp/verifier SEED_FILE=/tmp/verifier.seed DOMAIN=localhost OTP_PROVIDER=fake bun start
curl localhost:3000/.well-known/featherbook.json
```

The `fake` provider sends nothing and accepts the code `000000`.

Settings, API and limits: [docs/SERVICES.md](../../docs/SERVICES.md). Hosting: [deploy/README.md](../../deploy/README.md).
