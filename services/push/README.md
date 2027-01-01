# Push

Wakes a phone or a browser when something arrives for one of its keys. It reads all new gift wraps from one relay and posts a letter that the phone sealed for itself. For phones that Google or Apple wakes it writes a push without a text and sends it through Expo. It never learns who wrote or what.

```sh
openssl rand -hex 32 > /tmp/push.seed
STATE_DIRECTORY=/tmp/push SEED_FILE=/tmp/push.seed DOMAIN=localhost PORT=3003 \
  RELAY=wss://nostr.linky.fit bun start
```

The log counts wraps and the answers of push servers. `relay_away` and `relay_refuses` mean that nobody gets a push at the moment.

Settings, API and limits: [docs/SERVICES.md](../../docs/SERVICES.md#push). Hosting: [deploy/README.md](../../deploy/README.md).
