# Phone numbers

Turns a phone number, however it is written, into its one spelling. Identifiers, limits and contact circles are made from it, so the app and the verifier must get the same one. They do, because both use this code. The rules are in [docs/SERVICES.md](../../docs/SERVICES.md#identifiers).

```ts
readPersonal("0151 23456789", "DE"); // "+4915123456789", for a contact
readMobile("+420 212 345 678"); // null, because a landline gets no text message
countryOf("+421 9"); // "SK", also while somebody types
```

The number plans of [libphonenumber-js](https://gitlab.com/catamphetamine/libphonenumber-js) have about 300 kB, so the app loads this package only where somebody enters numbers. A new version of the plans must not change the spelling of a known number. The tests say so for Czech and Slovak numbers.
