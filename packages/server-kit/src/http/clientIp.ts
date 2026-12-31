import { isIP } from "node:net";

const LOOPBACK = /^(127\.|::1$)/;

/**
 * What limits are counted against: an IPv4 address or an IPv6 /56, because one home gets that many.
 * Only a proxy on this machine may name another client, and only the last hop it reports counts,
 * since the client controls the rest.
 */
export function clientNetwork(socketAddress: string, forwardedFor: string | null): string {
  const peer = unmap(socketAddress);
  const lastHop = unmap(forwardedFor?.split(",").at(-1)?.trim() ?? "");
  const address = LOOPBACK.test(peer) && isIP(lastHop) ? lastHop : peer;
  return isIP(address) === 6 ? prefix56(address) : address;
}

const unmap = (address: string): string => address.replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, "");

function prefix56(address: string): string {
  // URL normalises every spelling, including embedded IPv4, to plain hex groups.
  const withoutZone = address.replace(/%.*$/, "");
  const normal = new URL(`http://[${withoutZone}]`).hostname.slice(1, -1);
  const [head = "", tail] = normal.split("::");
  const left = head.split(":").filter(Boolean);
  const right = tail?.split(":").filter(Boolean) ?? [];
  const zeros = Array<string>(8 - left.length - right.length).fill("0");
  const [a, b, c, d = "0"] = [...left, ...zeros, ...right];
  return `${a}:${b}:${c}:${(parseInt(d, 16) & 0xff00).toString(16)}::/56`;
}
