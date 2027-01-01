# Engine

The real implementation of `Model` from `src/model`. The protocol is in `@vextr/core`, the clients of the verifier, the directories and the photo server in `@vextr/service-client`. This folder stores, decides when to do what, and shows it to the screens.

## How it fits together

- `storage/` keeps every table in memory as signals and writes changes to a `Database`: Evolu in the app (`src/evolu/database.ts`), maps in tests. Tables whose name starts with `_` stay on the device, all others sync.
- `state.ts`, `offersState.ts` and `chatsState.ts` compute everything the account knows from the tables. Nothing in them writes.
- The parts do the work: `relays`, `intake` (reading, with `hellos` for what is worth storing), `posting`, `friends`, `chats`, `reveal`, `directories`, `discovery`, `photos`, `reports` (sends mine and counts those of others), `nostr` (with `follows` for the people it knows), `prices`, `notices`, `wakes` (which push service wakes this phone for which keys). Most are loops that compare what should be there with what is there, so they continue after a crash or a restart. What goes out is saved first, so while the storage is full nothing is sent. `checks` finds what the user should confirm again.
- `session.ts` opens, restores and deletes accounts, and logs out of a device. `erase.ts` runs a second one in memory, for an account that is deleted by its recovery key only. Nothing is sent before `run()`. After a restore that is when all sync servers finished a round, or the user has reviewed the contacts. When the system starts the app in the background, it is when the sync servers have answered.
- `views/` turns state into what the screens read.
- `device/` is everything that differs between a browser and a phone. `parts.ts` and `model.ts` put it all together.

## Another configuration

`EXPO_PUBLIC_VEXTR` holds JSON that replaces parts of the defaults in `config.ts`. `isTest: true` allows servers on this machine without encryption, and `localHost` on one more address. With the variable set, `/dev-engine` offers the model as `window.vextr`; without it that code is not in the build.

`bun run dev` in the root starts all servers with such a configuration, see the [README](../../../../README.md#everything-on-your-computer). The code is in `test/dev`.

## Tests

- `bun run test` runs whole people against local relays, a verifier, directories, photo servers, the push service and a push server in one process, and two devices against a local Evolu relay.
- `bun test/browser/story.ts [folder]` builds the app and plays the story in one browser, with a separate storage for each person. The build stays in `folder` for the next run and must be deleted after a change.
- `BROWSER=webkit bun test/browser/reload.ts [folder]` reloads the page soon after a change, 50 times in a minute, and fails when a change is lost.
- `bun test/browser/measure.ts [--site folder] [--paced]` measures posting to 500 contacts and starting with 3,000 offers.
- `bun test/browser/versions.ts [folder]` starts the web app without a network, deploys new versions under it and switches its service worker off.
- `bun test/browser/push.ts [folder]` lets a push arrive in Chromium. The push server is ours, because a browser without a window of its own has none.

All of them use the ports from 47100. `FIRST_PORT` moves a run to others, and its build only works there.

## Data files

`data/places.json` comes from `scripts/places.ts`. `src/i18n/countryNames.json` comes from `scripts/countryNames.ts` and is only for phones. Browsers know the names of countries.
