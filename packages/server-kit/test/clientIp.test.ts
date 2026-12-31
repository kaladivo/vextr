import { expect, test } from "bun:test";
import { clientNetwork } from "../src/http/clientIp";

test.each([
  ["203.0.113.5", null, "203.0.113.5"],
  ["203.0.113.5", "10.0.0.1", "203.0.113.5"],
  ["127.0.0.1", "10.0.0.1, 198.51.100.7", "198.51.100.7"],
  ["::ffff:127.0.0.1", "198.51.100.7", "198.51.100.7"],
  ["::1", "::ffff:198.51.100.7", "198.51.100.7"],
  ["127.0.0.1", "nonsense", "127.0.0.1"],
  ["127.0.0.1", null, "127.0.0.1"],
  ["127.0.0.1", "2001:db8:1:2:3:4:5:6", "2001:db8:1:0::/56"],
  ["127.0.0.1", "2001:DB8:1:abcd::9", "2001:db8:1:ab00::/56"],
  ["127.0.0.1", "2001:db8::1", "2001:db8:0:0::/56"],
  ["fe80::1%en0", null, "fe80:0:0:0::/56"],
])("%s forwarding %p counts as %s", (socket, forwarded, network) => {
  expect(clientNetwork(socket, forwarded)).toBe(network);
});
