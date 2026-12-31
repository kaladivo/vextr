# Landing page

The page at <https://vextr.app>: static HTML in English, Czech and Slovak, one style sheet and one small script. A second page at `/network/`, `/cs/sit/` and `/sk/siet/` explains how the network is built and what lies where. A third one at `/friends-of-friends/`, `/cs/kamaradi-kamaradu/` and `/sk/kamarati-kamaratov/` shows step by step how a friend of a friend opens an offer. The rules are at `/rules/`, `/cs/pravidla/` and `/sk/pravidla/`, the privacy policy at `/privacy/`, `/cs/soukromi/` and `/sk/sukromie/`. The stores and the app link to both. The site loads nothing from other servers and sets no cookies.

```sh
bun run build      # into dist
bun run preview    # builds and serves dist by the routes of vercel.json, on port 4173
bun run check      # links, files, anchors, linked files of the repository, and nothing that the security policy would block
bun run typecheck
bun run share      # takes the pictures for shared links again, after a build
```

`share` needs a browser once: `bunx playwright-core install chromium-headless-shell`. Its pictures are kept in `share`, so a build needs no browser. Run it when the headline or the stall changes, then build again.

| Where | What |
|---|---|
| `src/texts` | One file per language. A missing text fails the typecheck |
| `src/site.ts` | The addresses of the page, the app and the repository, and the one for mail |
| `src/page.ts`, `src/network.ts`, `src/friends.ts` | The HTML of the three pages with pictures |
| `src/policies.ts` | The rules and the privacy policy. The list of what has no place on Vextr comes from the texts of `apps/app` |
| `src/parts.ts` | What the pages share: head, header, footer, offers, pictures with labels |
| `src/style.css` | Layout, colours and movement |
| `src/art` | The pictures. People, goods, icons and lamplight come from `apps/app`, so they change with the app |
| `src/client` | The script: the crowd, the thread on the front page, the masks on the page about friends of friends, and a hint about the visitor's language |
| `scripts/build.ts` | Puts it together, with fonts cut down to the letters that the pages use |

The page is complete without JavaScript. Only the long thread, the button for another mask and the movement are missing then.

On Vercel, set the root directory to `apps/landing` and include files outside of it. The rest is in `vercel.json`. It uses `routes` for the same reason as [the app](../app/README.md#hosting-on-the-web): a missing file under `assets` must not stay in the cache.

The fonts are Unbounded and Schibsted Grotesk under the SIL Open Font License. The licences are published under `/licences`.
