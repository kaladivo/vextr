# Media

A [Blossom](https://github.com/hzrd149/blossom) server for encrypted photos. They expire after 90 days, and the oldest go first when the disk is full.

```sh
openssl rand -hex 32 > /tmp/media.seed
STATE_DIRECTORY=/tmp/media SEED_FILE=/tmp/media.seed DOMAIN=localhost PORT=3002 bun start
```

Settings and limits: [docs/SERVICES.md](../../docs/SERVICES.md). Hosting: [deploy/README.md](../../deploy/README.md).
