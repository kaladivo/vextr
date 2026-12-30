import { check, parsed, readHex, readText } from "../parse";
import type { Hex } from "../secp";
import type { RelayUrl } from "../net/url";
import { readRelayList } from "../tags";

export type BunkerUri = { readonly signer: Hex; readonly relays: readonly RelayUrl[]; readonly secret?: string };

/** `bunker://<signer key>?relay=...&secret=...` */
export function parseBunkerUri(value: unknown): BunkerUri | null {
  return parsed(() => {
    const [, signer, query] = /^bunker:\/\/([0-9a-f]{64})\/?\?(.*)$/i.exec(readText(value, "bunker", 4000).trim()) ?? [];
    check(signer !== undefined && query !== undefined, "bunker");
    const params = new URLSearchParams(query);
    return {
      signer: readHex(signer.toLowerCase(), "signer key"),
      relays: readRelayList(params.getAll("relay")),
      secret: params.get("secret") || undefined,
    };
  });
}

export type ConnectUri = {
  readonly client: Hex;
  readonly relays: readonly RelayUrl[];
  readonly secret: string;
  readonly permissions: string;
  readonly name: string;
};

export function formatConnectUri({ client, relays, secret, permissions, name }: ConnectUri): string {
  const params: [string, string][] = [
    ...relays.map((relay): [string, string] => ["relay", relay]),
    ["secret", secret],
    ["perms", permissions],
    ["name", name],
  ];
  // Not URLSearchParams: it writes a space as "+", which some signers show as it is.
  return `nostrconnect://${client}?${params.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&")}`;
}
