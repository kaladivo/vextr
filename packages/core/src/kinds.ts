/** Provisional. Public kinds are absent from https://github.com/nostr-protocol/registry-of-kinds, the rest never leave a gift wrap. */
export const KIND = {
  delete: 5,
  reaction: 7,
  seal: 13,
  text: 14,
  file: 15,
  wrap: 1059,
  friend: 1596,
  pointer: 1597,
  control: 1598,
  attestation: 1599,
  /** Of NIP-56, but only inside wraps. */
  report: 1984,
  auth: 22242,
  remoteSigning: 24133,
  /** NIP-98. */
  httpAuth: 27235,
  offer: 30402,
  discovery: 31599,
} as const;
