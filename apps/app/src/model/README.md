# Model

The boundary between screens and everything below them. Screens import from `@/model` and never see Evolu, relays or keys. `demo/` and `src/engine` both implement `Model` from `model.ts`.

```tsx
import { model, useMarket } from "@/model";

function MarketScreen() {
  const { rows, empty } = useMarket();
  return <FlashList data={rows} ... onRefresh={() => model.market.refresh()} />;
}
```

## Rules

- **Hooks** are imported by name and give plain data. It is already sorted and filtered, and a row keeps its object while nothing in it changes, so rows can be memoized.
- **Actions** are called on `model`, for example `model.chats.accept(id)`. They never throw. Those that can fail return an `Outcome`: `{ ok: true, value }` or `{ ok: false, reason }`. Whatever has to wait for the network, such as a message or an offer, returns at once and shows its progress in the data.
- **No text.** Every state and `reason` is a key for the copy files. The type files say what each one means.
- `Id` is opaque: a key, a route parameter, an argument.
- `Page` is `loading`, `gone` or `ready` with the value.
- Times are unix seconds. Offers have only a coarse `Age`.
- Pictures: draw `photo.blurhash`, and call `usePhoto` in the component that shows the picture. It loads only while it is mounted.
- The rest of what `@/model` exports is constants (`CHIPS`, `SORTS`, `PAYMENTS`, `MAX_PHOTOS`) and small pure functions (`draftProblems`, `readPrice`, `withPremium`, `safetyTips`).

## Demo

`EXPO_PUBLIC_DEMO=market bun run web` starts the demo. Without the variable the app uses the engine, and only one of the two is in the bundle.

A scenario stays as it is until the user does something, then the network and the other person answer after a few seconds. `loadScenario(name)` and `scenarios` from `@/model/demo` switch while the app runs, for a developer screen only.

| Scenario | Shows |
| --- | --- |
| `market` | An account in use: offers of every kind, a crowded circle, new offers behind the pill, my offers in every state, a chat in every phase, two friend questions |
| `welcome`, `opening` | No account; storage still opening |
| `rules` | A new account, or an old one after the update, before the rules are agreed to |
| `hidden` | The market with offers that I hid or reported, one that others reported, a blocked chat and a hidden circle |
| `restore`, `restore-found`, `restore-nothing`, `restore-unreachable`, `restore-contacts` | Each step after the recovery key |
| `new` | Just looked around, nobody added. The whole phone flow works from here and fills the market |
| `web` | The same without an address book and with a browser extension |
| `denied` | Contacts, camera and notifications refused by the system |
| `lookup`, `lookup-waiting`, `lookup-limit`, `lookup-busy` | 184 of 248 looked up, limited access to contacts; a directory is silent; limit reached; too many new people at a directory today |
| `quiet` | Two friends, no offers, no chats, follows nobody and has nothing in Linky, my QR code was used |
| `nostr-locked`, `nostr-opening` | The signer did not open private lists; it is asked and there is nobody to show yet |
| `loading` | First load |
| `many` | 1,500 offers, 1,750 people, 200 chats, 2,000 messages in chat `open` |
| `offline`, `offline-empty` | Offline with and without content. `retryConnection` brings the connection back |
| `trouble` | Storage full, broken servers, no rate, failed photos, unreachable signer, verification ran out, somebody else with my number, expired QR code, a hidden circle |
| `notice` | Opened from a notification |
| `other-tab`, `app-too-old`, `storage-failed`, `private-window` | Problems of the whole app |

Chats in `market` have readable ids: `request-contact`, `request-friend`, `request-unproven`, `request-sent`, `request-waiting`, `open` (photo, reply, reactions, deleted, failed and waiting messages), `trade-proposed`, `trade-sent`, `trade-changed`, `agreed`, `reveal-asked`, `reveal-sent`, `reveal-declined`, `reveal-waiting`, `revealed`, `revealed-by-name` (also a finished trade), `declined`, `declined-by-me`, `cancelled`, `left`, `blocked`, `offer-ended`. Offers: `bike` (three photos), `eva-bitcoin`, `club-bitcoin` (cooling down), `foreign-photo` (asks first, gone, loading), `paused`, `ended`. The crowd is `taxi`. Friends: `marek` (new key), `ema` (waiting).

What to type to get a certain answer:

| Where | Input |
| --- | --- |
| Phone number ending in | `001` SMS unavailable, `002` daily limit, `003` too many requests, `004` offline, `005` failed, `006` too many codes, `007` wrong clock |
| SMS code | `111111` wrong, `222222` too many tries, `333333` expired, `444444` offline. Everything else works |
| Recovery key | anything that starts with `vextr1` works, the rest is invalid |
| Signer link | `bunker://demo`, or `bunker://refused`, `no-answer`, `unreachable`, `unsupported`, `directory-unavailable`, `offline` |
| Key | `nsec1demo` |
| Invite | `vextr:friend/demo`, `/expired`, `/used`, `/known`, `/own`; `vextr:club/demo`, `/cyclists` |
| Server address | containing `unreachable` or `unsupported` |
| Message | `fail` |

## Hooks and actions by screen

| Screen | Hooks | Actions |
| --- | --- | --- |
| Around everything | `useStatus`, `useSession`, `useBadges`, `useOpenedNotice` | `app`: `retryConnection`, `takeOver`, `restart`, `setNoticeText`, `forgetOpenedNotice`, `openSystemSettings` |
| Welcome, rules, restore | `useSession` | `session`: `lookAround`, `agreeToRules`, `restore`, `keepWaiting`, `startFresh`, `finishRestore`, `cancelRestore` |
| Phone number and code | `useVerification`, `useCountries` | `phone`: `checkNumber`, `sendCode`, `sendCodeAgain`, `confirmCode`, `changeNumber` |
| Choose contacts, review after a restore | `useContacts`, `useReview` | `phone`: `finishReview`, `readContacts`, `chooseContacts`, `importContacts`, `typeContacts`, `leaveOut`, `startLookup` |
| Looking up, result | `useLookup` | `phone`: `retryLookup` |
| Nostr | `useLogin`, `useFollows`, `usePrivateLists` | `nostr`: `startSigner`, `connectSignerLink`, `startExtension`, `signInWithKey`, `cancelLogin`, `signOut`, `retryFollows`, `openPrivateLists`, `findLinkyContacts`, `choose`, `addChosen` |
| My QR code, scan, invite link | `useMyCode`, `useCamera` | `invites`: `setMyName`, `newCode`, `newLink`, `read`, `addFriend`; `app.askForCamera` |
| Market | `useMarket`, `useFilters`, `useSetup` | `market`: `setFilters`, `refresh`, `showNew`, `save`, `hide`, `dismissSetup` |
| Filters | `useFilters`, `useMatches`, `usePlaces`, `useClubs` | `market.setFilters` |
| Crowd | `useCrowd` | `phone.leaveOut`, `market.hideCircle` |
| Offer detail, request | `useOffer`, `usePhoto`, `useRate`, `useReportReach` | `market`: `request`, `save`, `hide`, `block`, `report`, `hideCircle`; `chats.block`; `photos`: `allow`, `retry` |
| Hidden | `useHiddenOffers`, `useHiddenCircles` | `market`: `hide`, `hideCircle` |
| New offer, edit | `useDraft`, `useAudience`, `useRate`, `usePlaces` | `drafts`: `change`, `addPhotos`, `removePhoto`, `movePhoto`, `retryPhoto`, `discard`, `publish` |
| My offers, my offer | `useMyOffers`, `useMyOffer` | `offers`: `pause`, `resume`, `end`, `renew` |
| Chats | `useChats` | |
| Chat | `useChat`, `useMessages` | `chats`: `markRead`, `accept`, `decline`, `cancelRequest`, `leave`, `block`, `report`, `sendText`, `sendPhoto`, `retry`, `react`, `deleteMessage` |
| Trade | `useChat` | `chats`: `propose`, `agree`, `markDone`, `addToCalendar`; `offers.end` |
| Reveal | `useChat`, `useMyDetails` | `reveal`: `ask`, `accept`, `askInstead`, `decline`, `addAsFriend` |
| People | `usePeople`, `useFriends`, `useConnecting`, `useBlocked`, `useClubs` | `people`: `answer`, `leaveOut`, `unblock`, `resetCircle` |
| Blocked | `useBlocked`, `useChats` | `people.unblock`, `chats.unblock` |
| Friend | `useFriend` | `people`: `rename`, `leaveOut`, `remove`, `block`, `answer` |
| Clubs, join, share | `useClubs`, `useClub` | `clubs`: `create`, `join`, `leave`; `invites.read`; `market.setFilters`; `drafts.change` |
| Left out | `useAudience` | `people.leaveOut` |
| Me, phone numbers | `useMe` | `account`: `setName`, `setPhoto`, `setMainPhone`, `removePhone` |
| Recovery key | `useRecoveryKey`, `useBackedUp` | `account.markBackedUp` |
| Notifications | `useNotifications` | `account`: `setNotifications`, `setNoticeType`; `app.openSystemSettings` |
| Network, directories | `useNetwork`, `useLookup` | `network`: `add`, `remove`, `reset`, `planDirectories`, `changeDirectories` |
| Appearance, currency, language | `usePreferences` | `account.setPreferences` |
| About, log out, delete account | `useAbout`, `useBackedUp` | `account`: `exportDiagnostics`, `logOut`, `deleteAccount` |
| `/delete-account`, which no page leads to | | `session.erase` |

## For the engine

- Implement `Model` in `src/engine` and return it from `createEngine`. Functions are taken out of their objects, so they must not use `this`.
- Hooks return the same object until something in it changes. `useMessages`, `useChats` and `useMarket` also keep the objects of single rows.
- Use the pure functions here instead of writing them again, because the demo shows what they decide: `applyFilters`, `activeFilters`, `toRows`, `crowdOf`, `draftOf`, `draftProblems`, `previewOf`, `hasReceivers`, `changedTerms`, `safetyTips`, `nextStep`, `chatNote`.
- A change of these types affects both sides. Add rather than rename.
