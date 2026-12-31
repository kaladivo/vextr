import { expect, test } from "bun:test";
import { isPublicAddress, postLetter } from "../src/postLetter";

test.each([
  "0.0.0.0",
  "10.1.2.3",
  "100.64.0.1",
  "127.0.0.1",
  "169.254.169.254",
  "172.31.255.255",
  "192.168.1.1",
  "224.0.0.1",
  "255.255.255.255",
  "::",
  "::1",
  "::ffff:10.0.0.1",
  "::ffff:8.8.8.8",
  "64:ff9b::a00:1",
  "2001:0:4136:e378::1",
  "2002:a00:1::1",
  "fc00::1",
  "fd12:3456::1",
  "fe80::1",
  "ff02::1",
])("%s is not on the internet", (address) => {
  expect(isPublicAddress(address)).toBe(false);
});

test.each(["8.8.8.8", "144.126.249.138", "172.32.0.1", "2a00:1450:4014:801::200e", "2606:4700::1"])(
  "%s is on the internet",
  (address) => {
    expect(isPublicAddress(address)).toBe(true);
  },
);

test("a name that leads to this machine gets no connection", async () => {
  let connections = 0;
  using machine = Bun.listen({
    hostname: "localhost",
    port: 0,
    socket: { open: () => void connections++, data() {} },
  });
  const post = postLetter(`https://localhost:${machine.port}/a`, Uint8Array.of(1), "vapid");
  await expect(post).rejects.toThrow("No public address");
  await Bun.sleep(50);
  expect(connections).toBe(0);
});
