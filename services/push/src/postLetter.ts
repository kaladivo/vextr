import { lookup } from "node:dns";
import { request } from "node:https";
import { BlockList, isIPv6, type LookupFunction } from "node:net";
import { DAY } from "@vextr/server-kit";

const TIMEOUT_MS = 10_000;

/** Returns the status of the answer. Throws when there is none. */
export type PostLetter = (
  url: string,
  letter: Uint8Array,
  authorization: string,
) => Promise<number>;

const internal = new BlockList();
for (const range of [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "224.0.0.0/3",
])
  internal.addSubnet(...parseRange(range), "ipv4");
// These two hold an IPv4 address, which could be an internal one.
for (const range of ["2001::/32", "2002::/16"]) internal.addSubnet(...parseRange(range), "ipv6");

/** All IPv6 addresses of the internet. Outside of it are the local ones and the other spellings of IPv4. */
const internet = new BlockList();
internet.addSubnet("2000::", 3, "ipv6");

function parseRange(range: string): [network: string, prefix: number] {
  const [network = "", prefix] = range.split("/");
  return [network, Number(prefix)];
}

export const isPublicAddress = (address: string): boolean =>
  isIPv6(address)
    ? internet.check(address, "ipv6") && !internal.check(address, "ipv6")
    : !internal.check(address, "ipv4");

/** The connection goes to the addresses checked here, so a name cannot point elsewhere a moment later. */
const lookUpPublic: LookupFunction = (hostname, options, done) =>
  lookup(hostname, { ...options, all: true }, (error, found) => {
    const addresses = found?.filter(({ address }) => isPublicAddress(address)) ?? [];
    done(error ?? (addresses.length === 0 ? new Error("No public address") : null), addresses);
  });

/** Follows no redirects and does not read the answer. The name in `url` must not be an IP address. */
export const postLetter: PostLetter = (url, letter, authorization) =>
  new Promise((resolve, reject) => {
    const sent = request(url, {
      method: "POST",
      agent: false,
      lookup: lookUpPublic,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        Authorization: authorization,
        "Content-Encoding": "aes128gcm",
        "Content-Length": letter.length,
        "Content-Type": "application/octet-stream",
        TTL: DAY,
        Topic: "wake",
        Urgency: "high",
      },
    });
    sent.on("response", (response) => {
      response.destroy();
      resolve(response.statusCode ?? 0);
    });
    sent.on("error", reject);
    sent.end(letter);
  });
