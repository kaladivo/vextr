# Service client

The wire protocol of the Vextr services and the client that the app uses. It holds no server code. It runs in browsers and React Native and needs `crypto.getRandomValues`, `fetch`, `atob` and `btoa`. Services import the wire format from `@vextr/service-client/wire`.

`DirectoryClient` talks to a verifier and to a directory, because both speak the same protocol.

```ts
// Domains, pubkeys and OPRF keys are pinned in the app.
const [verifier, directory1, directory2] = pinned.map((server) => new DirectoryClient(server));

const { session } = await verifier.verifyPhone("tel:+420601234567", key);
const attestation = await verifier.confirm(session, code, key.pubkey);

const lookup = lookUpContacts(
  [
    { directory: directory1, attestation, key },
    { directory: directory2, attestation, key },
    { directory: verifier, attestation, key },
  ],
  identifiers,
);
for await (const contacts of lookup) save(contacts);
```

Every request ends after 20 seconds, photos after 4 minutes. Refusals are a `ServerError` with `code`, `retryAfter` and `remaining`. `time()` asks a verifier or directory for its time. Requests are signed with it, so they work on a phone with a wrong clock.

If the loop throws, for example because the phone went offline, loop over the same `lookup` again. It continues where it stopped and pays nothing twice. A new `lookUpContacts` call pays for the unfinished chunk again.

The curve work of a lookup is behind the `Ristretto` interface. By default `@noble/curves` does it, with pauses for the UI. On phones that takes a third of a second per contact, so the app passes the native `ristretto` of `@vextr/native-crypto` as an option.

The sources are asked in this order. Put the directories first: only they can refuse a newcomer with `verifier_daily_limit`, and whoever was asked before has already charged.

`verifier_daily_limit` means that the verifier brought too many new numbers today. Wait for `retryAfter`, then loop over the same `lookup` again. Another code would not help.

## Push

```ts
// On Android the keys come from UnifiedPush, in a browser from the subscription.
const applicationServerKey = await fetchVapidKey(pushServer);
const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
const { endpoint: url, keys } = subscription.toJSON();

const letter = sealLetter("Something new in Vextr", keys);
await registerWake(pushServer, { url, letter }, key, now); // for each key, again every few days
await registerWake(pushServer, { url, letter: null }, key, now); // ends it
```

A letter is sealed once and posted many times. It can have 512 bytes, which leaves 409 for the text.
