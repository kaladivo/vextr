import { type ServerKind, useNetwork } from "@/model";
import { SERVER_KINDS } from "@/model";

/** The texts and the name of one server of each kind. */
export const kinds = {
  directories: {
    heading: "account.network.directories",
    helper: "account.network.directoriesHelper",
    one: "account.network.kinds.directory",
  },
  relays: {
    heading: "account.network.nostrRelays",
    helper: "account.network.nostrRelaysHelper",
    one: "account.network.kinds.relay",
  },
  sync: {
    heading: "account.network.syncRelays",
    helper: "account.network.syncRelaysHelper",
    one: "account.network.kinds.syncRelay",
  },
  photos: {
    heading: "account.network.photoServers",
    helper: "account.network.photoServersHelper",
    one: "account.network.kinds.photoServer",
  },
  prices: {
    heading: "account.network.priceSources",
    helper: "account.network.priceSourcesHelper",
    one: "account.network.kinds.priceSource",
  },
} as const satisfies Record<ServerKind, { heading: string; helper: string; one: string }>;

export const isServerKind = (kind: string): kind is ServerKind => SERVER_KINDS.some((known) => known === kind);

export const useServer = (kind: string, address: string) => {
  const { servers } = useNetwork();
  return isServerKind(kind) ? servers[kind].find((server) => server.address === address) : undefined;
};
