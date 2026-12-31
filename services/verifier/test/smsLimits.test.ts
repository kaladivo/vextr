import { expect, test } from "bun:test";
import type { Environment } from "@vextr/server-kit";
import { codeOf, newKey, newPhone, outcomes, refusal } from "@vextr/server-kit/testing";
import { createVerifier } from "./createVerifier";

const HOUR = 3600;
/** Every request comes from its own IP unless one is given. */
let nextIp = 1;
const freshIp = () => `203.0.${nextIp >> 8}.${nextIp++ & 255}`;

async function senderFor(env: Environment = {}) {
  const node = createVerifier(env);
  // One client per call, all sharing the real clock: limits must hold without the client's help.
  const send = async (phone: string, ip = freshIp()) =>
    (await node.directoryClient(ip)).verifyPhone(phone, newKey());
  return { node, send };
}

const times = <T>(count: number, make: () => T): T[] => Array.from({ length: count }, make);

test("a number gets 3 codes per hour and 5 per day", async () => {
  const { node, send } = await senderFor();
  const phone = newPhone();
  expect(await outcomes(times(6, () => send(phone)))).toEqual({ ok: 3, too_many_codes: 3 });
  const { status, retryAfter } = await refusal(send(phone));
  expect(status).toBe(429);
  expect(retryAfter).toBeGreaterThan(HOUR - 60);
  await node.restart();
  expect(await codeOf(send(phone))).toBe("too_many_codes");
});

test("an IP gets 5 codes per hour, an IPv6 /56 counts as one", async () => {
  const { node, send } = await senderFor();
  const ipv4 = freshIp();
  expect(await outcomes(times(8, () => send(newPhone(), ipv4)))).toEqual({
    ok: 5,
    rate_limited: 3,
  });
  let host = 1;
  const ipv6 = () => `2001:db8:1:ab${(host++).toString(16).padStart(2, "0")}::1`;
  expect(await outcomes(times(8, () => send(newPhone(), ipv6())))).toEqual({
    ok: 5,
    rate_limited: 3,
  });
  await send(newPhone(), "2001:db8:1:ac00::1");
  await node.restart();
  expect(await codeOf(send(newPhone(), ipv4))).toBe("rate_limited");
});

test("only the last hop of X-Forwarded-For counts", async () => {
  const { send } = await senderFor();
  let spoofed = 1;
  const calls = times(7, () => send(newPhone(), `10.0.0.${spoofed++}, 203.0.113.200`));
  expect(await outcomes(calls)).toEqual({ ok: 5, rate_limited: 2 });
});

test("the whole verifier sends 40 codes per day", async () => {
  const { node, send } = await senderFor({ SMS_PER_COUNTRY_DAY: "40" });
  expect(await outcomes(times(45, () => send(newPhone())))).toEqual({ ok: 40, sms_daily_limit: 5 });
  await node.restart();
  expect(await codeOf(send(newPhone()))).toBe("sms_daily_limit");
  expect(node.logs.some((line) => line.includes('"alert":"sms_daily_limit"'))).toBe(true);
});

test("one calling code gets half of them, so expensive numbers cannot use up the day", async () => {
  const { node, send } = await senderFor();
  let next = 201_555_0100;
  const american = () => `tel:+1${next++}`;
  expect(await outcomes(times(25, () => send(american())))).toEqual({ ok: 20, sms_daily_limit: 5 });
  await node.restart();
  expect(await codeOf(send(american()))).toBe("sms_daily_limit");
  expect(node.logs.some((line) => line.includes('"alert":"sms_country_limit +1"'))).toBe(true);
  expect(await outcomes(times(21, () => send(newPhone())))).toEqual({ ok: 20, sms_daily_limit: 1 });
});

test("a refused request counts against nothing", async () => {
  const { send } = await senderFor({ SMS_PER_DAY: "4", SMS_PER_COUNTRY_DAY: "4" });
  const phone = newPhone();
  expect(await outcomes(times(9, () => send(phone)))).toEqual({ ok: 3, too_many_codes: 6 });
  await send(newPhone());
  expect(await codeOf(send(newPhone()))).toBe("sms_daily_limit");
});
