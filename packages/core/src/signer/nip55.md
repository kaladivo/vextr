# NIP-55 slot (Android signer apps)

Needs a native module with two calls, so it cannot live in this package. The app would write
`connectAndroidSigner(secp, native): Promise<Signer>` with the same `Signer` type:

- `native.intent(type, payload, extras)`: opens the signer (`nostrsigner:` scheme) and returns its result extras.
- `native.resolve(packageName, type, args)`: asks `content://<package>.<TYPE>` in the background, or returns null
  when the permission was not remembered.

Rules from the spec:

- `get_public_key` once, with the permissions `sign_event` of kind 27235, `nip44_encrypt` and `nip44_decrypt`. Save the
  package name and the key, never ask again.
- Try `resolve` first, then `intent`. If `resolve` returns a `rejected` column, stop there with `refused`.
- `RESULT_OK` with `rejected=true` is a refusal. Any other result code means the signer failed.
- Pass every signed event through `checkSigned`.
- The manifest needs `<queries>` for the `nostrsigner` scheme.
