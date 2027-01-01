# App

The Expo app for iOS, Android and the web. How to run it is in the [README of the repository](../../README.md#run-it).

| Where | What |
|---|---|
| `app` | The routes |
| `src/screens`, `src/shell`, `src/ui` | What people see |
| [`src/model`](src/model/README.md) | What screens may ask and do, and a demo of it |
| [`src/engine`](src/engine/README.md) | The real app behind the model |
| `vercel.json` | How the web app is built and served |

## Pushes through Google and Apple

Without the two settings below the app builds and works without them, and nobody sees the choice. With them the notification settings offer Google next to the push apps of UnifiedPush, and Apple on an iPhone. Nothing is chosen for anybody, and neither company learns of a phone before. The push service needs no setting, but it has to be the version that knows `expo:` addresses ([how it works](../../docs/SERVICES.md#push)).

| Variable at build time | |
|---|---|
| `EAS_PROJECT_ID` | The ID of the project at Expo |
| `GOOGLE_SERVICES_FILE` | The absolute path of `google-services.json`. Only for Android |

What the owner does once, by hand. Keep the files and keys outside of this repository and out of chats with agents:

1. Update the push service first: `deploy/deploy.sh root@HOST vextr-push`.
2. Make an account at [expo.dev](https://expo.dev), then run `bunx eas-cli@latest login` and `bunx eas-cli@latest init` in `apps/app`. It shows the project ID. If it writes something into `app.json`, take that out again. Set `EAS_PROJECT_ID` in your shell instead.
3. In the [Firebase console](https://console.firebase.google.com) make a project without Analytics and add an Android app with the package `app.vextr`. Download `google-services.json` and set `GOOGLE_SERVICES_FILE` to its path.
4. In Firebase, open Settings > Service accounts and generate a private key. Upload it with `bunx eas-cli@latest credentials`: Android > production > Google Service Account > Push Notifications (FCM V1).
5. For iPhones you need a paid Apple developer account. Run `bunx eas-cli@latest credentials` again, pick iOS and the profile `iphone`, and let it make the app ID `app.vextr` with push notifications and a push key. `bunx eas-cli@latest device:create` adds the iPhone that you test with.
6. Build. On your own computer, in the same shell:

   ```sh
   bun run prebuild
   bun run android --variant release
   ```

   Or at Expo, with the profiles in `eas.json`. For that, save both variables in the environment `production` with `bunx eas-cli@latest env:create`, the second one as a file, and then run `bunx eas-cli@latest build --profile apk` or `--profile iphone`. The APK must be signed with the same key as the one that people have.
7. Install it on one Android phone and one iPhone. Turn on notifications, choose Google or Apple under "When Vextr is closed" and press "Try it". Then close the app and let a friend write to you.
8. If nothing arrives, look at the page of the project at Expo, which shows errors of Google and Apple. The log of the push service shows `"push ok"` when Expo took the push.
9. Optional: turn on the enhanced push security at Expo, make an access token and set `EXPO_ACCESS_TOKEN` in `/etc/vextr/push.env` on the server.
10. Before the next version goes into a store, say in the privacy forms of Google and Apple that the app uses a device ID for its push notifications, when somebody turns them on.

What to expect: on Android about the same as with UnifiedPush. Apple wakes an app two or three times an hour at best, and never after it was swiped away. `IPHONE_TEXT` of the push service can change the second part for requests and chats.

## Hosting on the web

The web app runs at <https://web.vextr.app>. On Vercel, set the root directory to `apps/app` and include files outside of it. The rest is in `vercel.json`:

- **Real data only.** The build command empties `EXPO_PUBLIC_DEMO` and `EXPO_PUBLIC_VEXTR`, also when the project sets them.
- **Every page is `index.html`.** Under `_expo` and `assets` a missing file stays a 404, and a browser asks for it again the next time. This needs `routes`. With `headers`, Vercel lets browsers keep the 404 for a year, too.
- **The cache.** Everything under `_expo/static` and `assets` has a hash in its name and is kept for a year. A browser asks for the rest every time.
- **The service worker.** `bun run build:web` runs `scripts/serviceWorker.ts` after the export. See [below](#the-installed-app-and-its-service-worker).
- **Deleting an account without the app.** `/delete-account` takes a recovery key. The stores ask for such an address, `vextr.app/delete-account` leads to it, and search engines are told to leave it out.
- **Bun.** Vercel picks Bun 1.4 because of `bun.lock`.
- **The security policy.** The secret behind the recovery key is in the local storage of the browser, so only scripts of this site run, without `eval`. `wasm-unsafe-eval` is for SQLite and the QR reader. The app may connect to any `https:` and `wss:` address, because people choose their own relays and servers.

The policy allows one inline script by its hash, which picks light or dark before anything is drawn, and three inline styles. One is the empty sheet that react-native-web, Reanimated and expo-font fill from their scripts. One comes from expo-image and may change with a new version. The third has all styles of our own and is in `public/index.html`, so that the opening logo waits for no other file. After a change of the script or of the last two styles, `test/hosting.test.ts` fails and shows the new hash.

`vercel.json` has no effect in `bun run web` and `bun run preview:web`. After a deployment, look into the console of the browser for blocked files.

### The installed app and its service worker

`public/manifest.webmanifest` makes the web app installable. `src/shell/install.ts` knows how each browser does it, and the account page shows it. On iPhone, iPad and Safari on a Mac the installed app has its own storage and starts empty.

`src/serviceWorker` keeps the page and the hashed files of one version, so that the app opens without a network. Relays, photos and servers go past it.

- **The page** comes from the network. The kept one opens after two seconds without an answer, without a network, or when the host fails.
- **Files with a hash** come from the browser. The files of the version before stay, too, for a tab that is still open with it.
- **A new version** is kept completely or not at all. A page that is not of the same version as the files stops it.
- **Notifications** all come from the worker, because browsers on phones take none from a page. The page writes its own while nobody looks at it. When a push arrives, the worker shows the general text that the page sealed for it, unless the page is visible or has shown something better.
- **An open app** looks for a new version when it comes back into view and every hour. It loads it after five minutes without a touch or a key, and only where nobody loses anything: on a list, a chat or an offer, with nothing typed or open and everything saved (`src/shell/newVersion.ts`). The next start has it anyway. A tab that misses a script loads the page again (`src/shell/reloadForNewVersion.ts`).

**To switch the service worker off for everybody**, put `SERVICE_WORKER=off` in front of `bun run build:web` in `vercel.json` and deploy. `sw.js` then deletes what was kept and removes itself, also when the worker before it breaks every page. This happens the next time somebody opens Vextr, and the page after that comes without it. Accounts are not touched, but there are no notifications in the meantime. Take the variable out and deploy to bring it back. Do not delete `sw.js` instead: some browsers would go on with the old one.

`bun test/browser/versions.ts [folder]` tries all of this with several deployments, with `BROWSER=webkit` in Safari's engine.
