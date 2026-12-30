# Service client

The wire protocol of the Vextr services and the client that the app uses. It holds no server code. It runs in browsers and React Native and needs `crypto.getRandomValues`, `fetch`, `atob` and `btoa`. Services import the wire format from `@vextr/service-client/wire`.

`DirectoryClient` talks to a verifier and to a directory, because both speak the same protocol.

```ts
// Domains, pubkeys and OPRF keys are pinned in the app.
const [verifier, directory1, directory2] = pinned.map((server) => new DirectoryClient(server));

const { session } = await verifier.verifyPhone("tel:+420601234567", [key]);
const [attestation] = await verifier.confirm(session, code, [key.pubkey]);

const lookup = lookUpContacts(
  [
    { directory: directory1, purposes: ["circle"], attestation, key },
    { directory: directory2, purposes: ["circle"], attestation, key },
    { directory: verifier, purposes: ["discovery"], attestation, key },
  ],
  identifiers,
);
for await (const contacts of lookup) save(contacts);
```

If the loop throws, for example because the phone went offline, loop over the same `lookup` again. It continues where it stopped and pays nothing twice. A new `lookUpContacts` call pays for the unfinished chunk again.

The sources are asked in this order. Put the directories first: only they can refuse a newcomer with `verifier_daily_limit`, and whoever was asked before has already charged.

`verifier_daily_limit` means that the verifier brought too many new numbers today. Wait for `retryAfter`, then loop over the same `lookup` again. Another code would not help.
