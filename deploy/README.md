# Host a Vextr service

Run only what you want: a verifier, a directory, a media server, a push service. [docs/SERVICES.md](../docs/SERVICES.md) explains each setting.

You need a machine with Bun 1.4.5 at `/usr/local/bin/bun`, [Caddy](https://caddyserver.com/docs/install), and a DNS name for each service.

| Service | Settings and seed in `/etc/vextr` | Example |
|---|---|---|
| `vextr-verifier` | `verifier.env`, `verifier.seed` | `services/verifier/deploy/example.env` |
| `vextr-directory@1` | `directory-1.env`, `directory-1.seed` | `services/directory/deploy/example.env` |
| `vextr-media` | `media.env`, `media.seed` | `services/media/deploy/example.env` |
| `vextr-push` | `push.env`, `push.seed` | `services/push/deploy/example.env` |

1. Make a seed on your own computer, store it in a password manager, copy it over once, and delete the file. Every service gets its own:

   ```sh
   openssl rand -hex 32 > directory-1.seed
   ssh root@HOST 'mkdir -p /etc/vextr && umask 077 && cat > /etc/vextr/directory-1.seed' < directory-1.seed
   ```

   If a seed is lost, people have to verify or look up their contacts again. Without that of the push service, browsers get no pushes until their app has registered again. If it leaks, others can act in your name.
2. Copy the example to `/etc/vextr` (mode 600) and fill it in. Services on one machine need different ports. Write `DOMAIN` and `PORT` without quotes, because the deploy script reads them, too.
3. Merge `Caddyfile.example` into `/etc/caddy/Caddyfile`, including its first block, and run `systemctl restart caddy`.
4. Run `deploy/deploy.sh root@HOST vextr-directory@1`. Name several services to install them all. Run it again for every update. If the new version does not answer with its own domain, the script goes back to the previous version and its unit.

A directory needs the `pubkey` of a verifier for `ACCEPTS`. It is in `https://<verifier>/.well-known/featherbook.json`. Whoever you accept can vouch for made-up numbers, up to `NEW_NUMBERS_PER_DAY`.

The push service has to reach any address on port 443, because phones choose their push server.

Contact circles need two directories, so that neither operator can compute them alone. That only helps when two different people run them. For a demonstration, `vextr-directory@1` and `vextr-directory@2` run side by side, each with its own seed, domain and port.

`systemctl show 'vextr-*' -p Id -p MemoryCurrent -p MemoryPeak` shows whether the memory limits fit.
