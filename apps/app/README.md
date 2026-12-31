# App

The Expo app for iOS, Android and the web. How to run it is in the [README of the repository](../../README.md#run-it).

| Where | What |
|---|---|
| `app` | The routes |
| `src/screens`, `src/shell`, `src/ui` | What people see |
| [`src/model`](src/model/README.md) | What screens may ask and do, and a demo of it |
| [`src/engine`](src/engine/README.md) | The real app behind the model |
| `vercel.json` | How the web app is built and served |

## Hosting on the web

The web app runs at <https://web.vextr.app>. On Vercel, set the root directory to `apps/app` and include files outside of it. The rest is in `vercel.json`:

- **Real data only.** The build command empties `EXPO_PUBLIC_DEMO` and `EXPO_PUBLIC_VEXTR`, also when the project sets them.
- **Every page is `index.html`.** Under `_expo` and `assets` a missing file stays a 404, and a browser asks for it again the next time. This needs `routes`. With `headers`, Vercel lets browsers keep the 404 for a year, too.
- **The cache.** Everything under `_expo/static` and `assets` has a hash in its name and is kept for a year. A browser asks for the rest every time.
- **Tabs that stay open.** A deployment removes the scripts of the old version. When a tab asks for one of them, `src/shell/reloadForNewVersion.ts` loads the page again, at the same address.
- **Deleting an account without the app.** `/delete-account` takes a recovery key. The stores ask for such an address, `vextr.app/delete-account` leads to it, and search engines are told to leave it out.
- **Bun.** Vercel picks Bun 1.4 because of `bun.lock`.
- **The security policy.** The secret behind the recovery key is in the local storage of the browser, so only scripts of this site run, without `eval`. `wasm-unsafe-eval` is for SQLite and the QR reader. The app may connect to any `https:` and `wss:` address, because people choose their own relays and servers.

The policy allows three inline styles by their hashes. One is the empty sheet that react-native-web, Reanimated and expo-font fill from their scripts. One comes from expo-image and may change with a new version. The third has all styles of our own and is in `public/index.html`, so that the opening logo waits for no other file. After a change of the last two, `test/hosting.test.ts` fails and shows the new hash.

`vercel.json` has no effect in `bun run web` and `bun run preview:web`. After a deployment, look into the console of the browser for blocked files.
