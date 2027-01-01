# Vextr

Vextr is an app for trading bitcoin, things and services with your friends and the people they know. It runs on iOS, Android and the web, and sends encrypted offers and chats over ordinary [nostr](https://github.com/nostr-protocol/nostr) relays.

Website: <https://vextr.app>. Web app: <https://web.vextr.app>.

<img src="docs/images/offer.png" width="320" alt="An offer to sell bitcoin. Under the price, the app lists how it reached you: a friend of Marek, a shared contact Eva, and a club.">

The picture shows demo data. Every offer has its own made-up avatar. The app shows how an offer reached you. Names stay hidden until both sides agree to show them, though contacts in common can still give someone away.

## State

This is early software. Nobody has audited the code or the protocol, and both can still change in ways that break older versions. Today one operator runs the verifier and both directories. That operator could work out who has whose number, and read offers meant for friends of friends. The design needs different people to run the directories, and that has not happened yet. Read [what Vextr does not hide](docs/PROTOCOL.md#8-what-this-does-not-hide) before you rely on it.

## Run it

You need [Bun](https://bun.sh) 1.4.5.

```sh
git clone https://github.com/kaladivo/vextr.git
cd vextr
bun install
```

With demo data, without an account or a server:

```sh
EXPO_PUBLIC_DEMO=market bun run web
```

`market` is one of many scenarios. The [model README](apps/app/src/model/README.md#demo) lists the others and what to type to get a certain answer.

The real app:

```sh
bun run web
```

It opens on <http://localhost:8081>. It uses the live relays and servers, so what you post there is real. A phone number is optional. You can add friends with a QR code, a link or nostr instead. Text codes go to mobile numbers of all countries, but we cannot promise that a text message arrives everywhere.

On a phone or a simulator you need Xcode or the Android SDK. The first run creates the native project and takes a while.

```sh
bun run ios
bun run android
```

To build the web app and look at the result:

```sh
bun run build:web     # into apps/app/dist
bun run preview:web
```

## Everything on your computer

```sh
bun run dev
```

This starts all relays and servers on your computer and the web app at <http://localhost:4709>, which talks only to them. Every phone number is confirmed with the code `000000`, and nobody gets a message. The data stays in `.dev/4700` for the next start. Ctrl+C ends all of it.

| | |
|---|---|
| `bun run dev --empty` | Deletes the data first |
| `bun run dev --port 4800` | Another stack next to the first, with its own data. It uses the ports 4800 to 4821 |
| `bun run dev --lan` | For a phone or an emulator, see below. `--host <address>` sets the address yourself |
| `bun run dev --paced` | The app pauses between messages, as with real relays. Otherwise it sends without pauses |
| `bun run dev --strfry` | Real [strfry](https://github.com/hoytech/strfry) relays instead of the small ones. Needs Docker |
| `bun run dev:servers` | Without the web app. Takes the same options |

`.dev/4700/config.json` is the configuration for any other build: `EXPO_PUBLIC_VEXTR="$(cat .dev/4700/config.json)"`.

### With people

While the stack runs, fill it with people who know each other:

```sh
bun run dev:people 200
```

They have numbers, names, contacts who are partly not on Vextr, friends by link and through nostr, offers in Czech, Slovak and English, and chats. On an Apple M1 Max, 50 people take a quarter of a minute, 200 less than one, and 1,000 about nine. The command prints the recovery keys of a few of them. Choose "I have an account" in the app and enter one to be that person. All of them are in `.dev/4700/people.json`. `--seed 2` gives other people, and the same seed always gives the same ones.

Afterwards they are offline: their offers and messages are on the relays, but nobody answers. `bun run dev:people --online 20` opens the apps of 20 of them, who accept every request and answer every message until Ctrl+C.

### On a phone or an emulator

```sh
bun run dev --lan
bun run android --port 4709     # or ios, in another terminal
```

`--lan` uses the address of your computer in the network for everything, because offers and links hold the addresses of the relays. A phone in the same Wi-Fi reaches it, and so do a simulator and an emulator, which needs no `10.0.2.2`. The port makes the app load its code from this stack. When Android asks about nearby devices, allow it. Only development builds may talk to servers without encryption, and a browser on the phone cannot run the web app this way.

### What is different from the real thing

- The small relays are a test program. They return at most 500 events at once, and the one that carries only inboxes wants a login first. But they never slow anybody down or refuse an event, and they keep everything until it expires. `--strfry` runs a real relay program, which also takes everything here and wants no login.
- The Evolu relay is the real one. It is always reachable from your network, also without `--lan`.
- The verifier, the directories and the photo server are the real programs with their limits lifted, one process, and keys that anybody can work out. Never use them for anything else. The verifier refuses the fake code with `NODE_ENV=production`, and for any `DOMAIN` that can be reached from the internet.
- The push service is the real program as well, and the only one that talks to the internet: it posts to the server of the browser or app that wakes Vextr, and refuses addresses in your own network. The web app of `bun run dev` cannot be woken, because only a finished build has a service worker. An Android phone with a push app can, with `--lan`.
- One bitcoin always costs 90,000 dollars.

## What is where

| Folder | What it is |
|---|---|
| [`apps/app`](apps/app) | The Expo app. Screens read from [`src/model`](apps/app/src/model/README.md). Behind it is either the demo or the real [`src/engine`](apps/app/src/engine/README.md) |
| [`packages/core`](packages/core/README.md) | The protocol: keys, friends, offers, chats, relay connections. No UI and no storage |
| [`packages/native-crypto`](packages/native-crypto/README.md) | secp256k1, ristretto255, AES and SHA-256. Native code on phones, `@noble` on the web |
| [`packages/phone-numbers`](packages/phone-numbers/README.md) | Turns a phone number, however it is written, into its one spelling |
| [`packages/service-client`](packages/service-client/README.md) | The client for the services, and their wire format |
| [`packages/server-kit`](packages/server-kit/README.md) | What the four services share |
| [`packages/unified-push`](packages/unified-push/README.md) | Wakes the closed app on Android, without Google, and after a push of Google |
| [`services/verifier`](services/verifier/README.md) | Checks a phone number or an npub once and signs that it did |
| [`services/directory`](services/directory/README.md) | Holds one part of the secret behind contact circles |
| [`services/media`](services/media/README.md) | Stores encrypted photos |
| [`services/push`](services/push/README.md) | Wakes phones and browsers when something arrives for them |
| [`deploy`](deploy/README.md) | Script and guide for hosting the services |
| [`docs`](docs) | The protocol and the services |

## How it works

- Your account is one recovery key, which looks like `vextr1…`. All keys of the app come from it. None comes from your nostr identity, and you only need one if you want to add people you follow or have in a private contact list, such as the one of Linky.
- Offers, requests and chats are NIP-59 gift wraps. A relay sees the key a message is for, but the message does not say who wrote it. The relay also sees IP addresses and which keys one connection asks for.
- Every offer has its own key. So does every request you send.
- An offer goes to a set of circles, each with its own key. Your friends share one with you. Everyone who confirmed their own number and saved the same contact can find the circle of that contact. A club has one, too, and its link is the invitation.
- To find the circle of a contact, the app asks two directories. They answer without seeing the number, and only both answers together give the key.
- Your own devices sync through [Evolu](https://github.com/evoluhq/evolu) relays, end-to-end encrypted.

[docs/PROTOCOL.md](docs/PROTOCOL.md) has the whole protocol. [docs/SERVICES.md](docs/SERVICES.md) explains the four services, their settings and what each operator can see.

## Run your own servers

You can host a verifier, a directory, a media server or a push service, each on its own. [deploy/README.md](deploy/README.md) explains it step by step. A server with Bun, Caddy and a DNS name for each service is enough. To verify phone numbers you also need an account at [Prelude](https://prelude.so), which sends the text messages.

To try all of them on your computer, use [`bun run dev`](#everything-on-your-computer).

## Change relays and servers

**In the app**, open Account, then Network. You can add nostr relays to the recommended ones, change the sync relays, photo servers and price sources, and change the directories. There must be at least two directories, and they must accept your verifier. The app cannot change the verifier.

**In your own build**, change the defaults in [`apps/app/src/engine/config.ts`](apps/app/src/engine/config.ts). A verifier or directory needs its domain, its `pubkey` and its `oprfKeys`. The server shows the last two at `https://<domain>/.well-known/featherbook.json`, as `pubkey` and `oprf.keys`. The nostr relays are listed in [`packages/core/src/net/roles.ts`](packages/core/src/net/roles.ts). When somebody adds a directory by hand, the app also shows the relays from its settings, `DISCOVERY_RELAYS` and `OFFER_RELAYS`, and uses them after a yes.

For a try without editing files, `EXPO_PUBLIC_VEXTR` replaces whole entries of these defaults:

```sh
EXPO_PUBLIC_VEXTR='{"photoServers":["https://media.example.org"]}' bun run web
```

People find each other through phone numbers only if they use the same verifier and the same directories. With your own set you start a separate network of contacts.

## Tests

```sh
bun run test
bun run typecheck
bun run lint
```

The tests start their own relays and servers on your computer. They need no account and send no text messages.

Three more build the web app and use it in a real browser. One plays a whole trade between three people, one agrees to the rules, reports, blocks and takes it back, and in the last one three people report an offer and a fourth stops seeing it:

```sh
cd apps/app
bunx playwright-core install chromium
bun test/browser/story.ts
bun test/browser/blocks.ts
bun test/browser/reports.ts
```

## Licence

Vextr is under the [MIT licence](LICENSE). Some things in this repository come from others and keep their own:

- The fonts Schibsted Grotesk and Unbounded are under the SIL Open Font License 1.1. The texts are next to the fonts, for [Schibsted Grotesk](apps/app/assets/fonts/OFL-SchibstedGrotesk.txt) and [Unbounded](apps/app/assets/fonts/OFL-Unbounded.txt).
- [libsecp256k1](packages/native-crypto/vendor/secp256k1/COPYING) is under the MIT licence of its own authors.
- [libsodium](packages/native-crypto/vendor/libsodium/LICENSE) is under the ISC licence of its author.
- The list of places in Czechia and Slovakia comes from [GeoNames](https://www.geonames.org), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We shortened it.
- The names of countries in the phone apps come from [Unicode CLDR](https://cldr.unicode.org), under the [Unicode licence](https://www.unicode.org/license.txt).

[THIRD_PARTY_LICENCES.md](THIRD_PARTY_LICENCES.md) lists the packages in the app with their licences.
