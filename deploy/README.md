# Host a Vextr service

Run only what you want: a verifier, a directory, a media server. [docs/SERVICES.md](../docs/SERVICES.md) explains each setting.

You need a machine with Bun 1.4.5 at `/usr/local/bin/bun`, [Caddy](https://caddyserver.com/docs/install), and a DNS name for each service.

| Service | Settings and seed in `/etc/vextr` | Example |
|---|---|---|
| `vextr-verifier` | `verifier.env`, `verifier.seed` | `services/verifier/deploy/example.env` |
| `vextr-directory@1` | `directory-1.env`, `directory-1.seed` | `services/directory/deploy/example.env` |
| `vextr-media` | `media.env`, `media.seed` | `services/media/deploy/example.env` |

1. Make a seed on your own computer, store it in a password manager, copy it over once, and delete the file. Every service gets its own:

   ```sh
   openssl rand -hex 32 > directory-1.seed
   ssh root@HOST 'mkdir -p /etc/vextr && umask 077 && cat > /etc/vextr/directory-1.seed' < directory-1.seed
   ```

   If a seed is lost, people have to verify or look up their contacts again. If it leaks, others can act in your name.
2. Copy the example to `/etc/vextr` (mode 600) and fill it in. Services on one machine need different ports. Write `DOMAIN` and `PORT` without quotes, because the deploy script reads them, too.
3. Merge `Caddyfile.example` into `/etc/caddy/Caddyfile`, including its first block, and run `systemctl restart caddy`.
4. Run `deploy/deploy.sh root@HOST vextr-directory@1`. Name several services to install them all. Run it again for every update. If the new version does not answer with its own domain, the script goes back to the previous version and its unit.

A directory needs the `pubkey` of a verifier for `ACCEPTS`. It is in `https://<verifier>/.well-known/featherbook.json`. Whoever you accept can vouch for made-up numbers, up to `NEW_NUMBERS_PER_DAY`.

Contact circles need two directories, so that neither operator can compute them alone. That only helps when two different people run them. For a demonstration, `vextr-directory@1` and `vextr-directory@2` run side by side, each with its own seed, domain and port.

`systemctl show 'vextr-*' -p Id -p MemoryCurrent -p MemoryPeak` shows whether the memory limits fit.

## Coming from vextr-node

| Before | After | |
|---|---|---|
| `vextr-node` | `vextr-verifier` | Same domain, port and seed. Its identity, attestations and discovery hashes stay valid. Its circle key is no longer used |
| `vextr-node2` | `vextr-directory@2` | Same domain, port and seed |
| | `vextr-directory@1` | New domain, port and seed. All contact circles change with it, so everybody looks up their contacts once more. Nobody needs a new code |
| `vextr-media` | `vextr-media` | Keeps its domain, port, seed and photos |

1. Copy `node.seed` to `verifier.seed` and `node2.seed` to `directory-2.seed`. Make a new `directory-1.seed`.
2. Write `verifier.env`, `directory-1.env` and `directory-2.env` from the examples. `DIRECTORY_DOMAIN` is now `DOMAIN`, `ATTESTS` is gone, and `PORT` moved from the unit to the settings.
3. In both directory files, set `NEW_NUMBERS_PER_DAY` above the number of existing users. The directories start without known numbers, so everybody counts as new.
4. In `media.env`, add `DOMAIN` and `PORT=3002`. Keep `MEDIA_DOMAIN` until the update has worked, because the old version needs it if the script goes back.
5. Update the Caddyfile and restart Caddy.
6. Run `systemctl stop vextr-node vextr-node2`, then deploy all four services. If something fails, stop the new ones and start the old ones again.
7. When everything works, run `systemctl disable vextr-node vextr-node2` and delete their units, their folders in `/opt` and `/var/lib/private`, their seeds and settings, and `MEDIA_DOMAIN`.
8. After a few days, remove `NEW_NUMBERS_PER_DAY` and restart the directories.
