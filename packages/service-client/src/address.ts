import type { Fetch } from "./http";

export interface ServerAddress {
  domain: string;
  /** Only for development. Defaults to https on the domain. */
  baseUrl?: string;
  fetch?: Fetch;
}

export const resolveAddress = (address: ServerAddress): Required<ServerAddress> => ({
  domain: address.domain,
  baseUrl: address.baseUrl ?? `https://${address.domain}`,
  // Browsers refuse to run `fetch` as a method of another object.
  fetch: address.fetch ?? ((url, init) => fetch(url, init)),
});
