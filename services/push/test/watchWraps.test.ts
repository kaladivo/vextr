import { expect, test } from "bun:test";
import { cleanUpLater } from "@vextr/server-kit/testing";
import { watchWraps } from "../src/watchWraps";
import { startRelay, until } from "./fakeRelay";

const key = "ab".repeat(32);

function watch(relay: { url: string }) {
  const keys: string[] = [];
  const problems: string[] = [];
  const stop = watchWraps(relay.url, {
    onKey: (found) => keys.push(found),
    onProblem: (problem) => problems.push(problem),
    retryAfterMs: 20,
    checkEveryMs: 200,
  });
  cleanUpLater(stop);
  return { keys, problems, stop };
}

test("connects again after the relay hung up, without an alert, until it is stopped", async () => {
  const relay = startRelay();
  const { keys, problems, stop } = watch(relay);
  await until(() => relay.asked.length === 1);
  relay.hangUp();
  await until(() => relay.asked.length === 2);
  relay.receive(key);
  await until(() => keys.length === 1);
  await Bun.sleep(500);
  expect(keys).toEqual([key]);
  expect(problems).toEqual([]);
  stop();
  relay.hangUp();
  await Bun.sleep(500);
  expect(relay.connections).toBe(2);
});

test("reports a relay that cannot be reached, and goes on trying", async () => {
  const { problems } = watch({ url: "ws://127.0.0.1:1" });
  await until(() => problems.length === 2);
  expect(problems).toEqual(["relay_away", "relay_away"]);
});

test("reports a connection that says nothing any more, and opens another one", async () => {
  const relay = startRelay();
  const { keys, problems } = watch(relay);
  await until(() => relay.asked.length === 2);
  expect(problems).toEqual([]);
  relay.answer = null;
  await until(() => problems.length === 1);
  expect(problems).toEqual(["relay_away"]);
  relay.answer = ["EOSE", "wraps"];
  await until(() => relay.connections === 2);
  await Bun.sleep(500);
  const before = problems.length;
  await Bun.sleep(500);
  expect(problems).toHaveLength(before);
  relay.receive(key);
  await until(() => keys.length === 1);
});

test("never asks the same twice, because nostr-rs-relay would not answer", async () => {
  const relay = startRelay();
  watch(relay);
  await Bun.sleep(1200);
  expect(new Set(relay.asked).size).toBeGreaterThan(1);
});

test("reports a relay that wants a login", async () => {
  const relay = startRelay();
  relay.answer = ["CLOSED", "wraps", "auth-required: we only serve gift wraps to their recipient"];
  const { problems } = watch(relay);
  await until(() => problems.length === 2);
  expect(problems).toEqual(["relay_refuses", "relay_refuses"]);
});

test("ignores what is not a wrap for a key", async () => {
  const relay = startRelay();
  const { keys } = watch(relay);
  await until(() => relay.asked.length === 1);
  for (const message of ["nonsense", "{}", "null", '["EVENT"]', '["EVENT","wraps",{"tags":[["e"]]}]'])
    relay.send(message);
  relay.receive("not a key");
  relay.receive(key);
  await until(() => keys.length > 0);
  expect(keys).toEqual([key]);
});
