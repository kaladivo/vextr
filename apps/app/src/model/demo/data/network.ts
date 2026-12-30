import type { Network, ServerKind, ServerRow } from "../../network";

const RECOMMENDED: Record<ServerKind, readonly string[]> = {
  directories: ["https://one.directory.example", "https://two.directory.example"],
  relays: ["wss://nos.lol", "wss://relay.damus.io", "wss://nostr.eu.freedomrelay.dev"],
  sync: ["wss://sync.example", "wss://free.evoluhq.com"],
  photos: ["https://photos.example"],
  prices: ["https://api.coinbase.com", "https://api.kraken.com"],
};

export function server(address: string, change: Partial<ServerRow> = {}): ServerRow {
  return {
    address,
    name: address.replace(/^\w+:\/\//, "").replace(/\/$/, ""),
    status: "connected",
    recommended: true,
    canRemove: true,
    ...change,
  };
}

export const recommended = (kind: ServerKind): readonly ServerRow[] => RECOMMENDED[kind].map((address) => server(address));

/** Two have to stay. */
const directories = recommended("directories").map((row) => ({ ...row, canRemove: false }));
const verifier = { name: "verifier.example", status: "connected" } as const;

export const network = (): Network => ({
  verifier,
  servers: {
    directories,
    relays: recommended("relays"),
    sync: recommended("sync"),
    photos: recommended("photos"),
    prices: recommended("prices"),
  },
  hasOneOperator: true,
});

export const brokenNetwork = (): Network => ({
  verifier,
  servers: {
    directories: directories.map((row, i) => (i === 1 ? { ...row, status: "unreachable" } : row)),
    relays: [
      server("wss://nos.lol"),
      server("wss://relay.damus.io", { status: "connecting" }),
      server("wss://nostr.eu.freedomrelay.dev", { status: "unreachable" }),
      server("wss://relay.at-home.example", { status: "error", recommended: false }),
    ],
    sync: [server("wss://sync.example", { status: "error" }), server("wss://free.evoluhq.com")],
    photos: [server("https://photos.example", { status: "unreachable" })],
    prices: [server("https://api.coinbase.com", { status: "error" }), server("https://api.kraken.com", { status: "unreachable" })],
  },
  hasOneOperator: true,
});

export const offlineNetwork = (): Network => {
  const { servers } = network();
  const silent = (kind: ServerKind) => servers[kind].map((row) => ({ ...row, status: "unreachable" as const }));
  return {
    verifier: { ...verifier, status: "unreachable" },
    servers: {
      directories: silent("directories"),
      relays: silent("relays"),
      sync: silent("sync"),
      photos: silent("photos"),
      prices: silent("prices"),
    },
    hasOneOperator: true,
  };
};
