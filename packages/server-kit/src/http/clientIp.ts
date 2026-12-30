import { isIP } from "node:net";

const LOOPBACK = /^(127\.|::1$)/;

/**
 * What limits are counted against: an IPv4 address or an IPv6 /64. Only a proxy on this machine may
 * name another client, and only the last hop it reports counts, since the client controls the rest.
 */
export function clientNetwork(socketAddress: string, forwardedFor: string | null): string {
  const peer = unmap(socketAddress);
  const lastHop = unmap(forwardedFor?.split(",").at(-1)?.trim() ?? "");
  const address = LOOPBACK.test(peer) && isIP(lastHop) ? lastHop : peer;
  return isIP(address) === 6 ? prefix64(address) : address;
}

const unmap = (address: string): string => address.replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, "");

function prefix64(address: string): string {
  // URL normalises every spelling, including embedded IPv4, to plain hex groups.
  const withoutZone = address.replace(/%.*$/, "");
  const normal = new URL(`http://[${withoutZone}]`).hostname.slice(1, -1);
  const [head = "", tail] = normal.split("::");
  const left = head.split(":").filter(Boolean);
  const right = tail?.split(":").filter(Boolean) ?? [];
  const zeros = Array<string>(8 - left.length - right.length).fill("0");
  return `${[...left, ...zeros, ...right].slice(0, 4).join(":")}::/64`;
}
