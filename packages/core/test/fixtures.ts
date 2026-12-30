import { keyPair, nobleSecp, type BitcoinOffer, type KeyPair, type ListingOffer, type MediaFile } from "../src/index";

export const NOW = 1_800_000_000;
export const RELAYS = ["wss://one.example", "wss://two.example"];

export function key(n: number): KeyPair {
  return keyPair(nobleSecp, new Uint8Array(32).fill(n));
}

export function required<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("expected a value");
  return value;
}

export const photo: MediaFile = {
  urls: [`https://media.example/${"cd".repeat(32)}`, `https://backup.example/${"cd".repeat(32)}`],
  mimeType: "image/jpeg",
  key: "11".repeat(32),
  nonce: "22".repeat(12),
  encryptedHash: "cd".repeat(32),
  originalHash: "ef".repeat(32),
  size: 12345,
  width: 1200,
  height: 900,
  blurhash: "LEHV6nWB2yk8pyo0adR*.7kCMdnj",
};

const base = {
  id: "ffeeddccbbaa99887766554433221100",
  title: "Kolo Author",
  text: "Najeto 500 km.\nCena k jednání 🚲",
  areas: [
    { name: "Brno-střed", cell: "u2ed4", distance: 5 },
    { name: "Olomouc", cell: "u2ey8", distance: 25 },
  ],
  remote: false,
  payments: ["cash", "lightning"],
  images: [photo],
  languages: ["cs", "en"],
  status: "active",
  publishedAt: NOW,
  expiresAt: NOW + 14 * 86400,
  revision: 1,
  editedAt: NOW,
  relays: RELAYS,
} as const;

export const bike: ListingOffer = {
  ...base,
  type: "item",
  side: "sell",
  price: { type: "amount", amount: "4500", currency: "CZK", per: null },
};

export const sats: BitcoinOffer = {
  ...base,
  type: "bitcoin",
  side: "buy",
  images: [],
  remote: true,
  areas: [],
  payments: ["cash", "bank"],
  terms: {
    currency: "CZK",
    min: "1000",
    max: "5000",
    premium: -1.5,
    networks: ["lightning"],
  },
};
