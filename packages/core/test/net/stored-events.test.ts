import { afterAll, expect, test } from "bun:test";
import { appendFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unixNow, type NostrEvent } from "../../src/index";
import { StoredEvents } from "./stored-events";

const folder = mkdtempSync(join(tmpdir(), "vextr-relay-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

let made = 0;
const event = (kind: number, tags: string[][] = []): NostrEvent => ({ id: `id ${++made}`, pubkey: "me", kind, tags, created_at: made, content: "", sig: "" });

test("a relay finds events by every part of a filter, the newest first", () => {
  const events = new StoredEvents();
  const [one, two, three] = [event(1, [["p", "a"]]), event(1, [["p", "b"], ["p", "a"]]), event(2, [["p", "a"], ["long", "a"]])];
  for (const each of [one, two, three]) events.set(each.id, each);

  expect(events.matching({})).toEqual([three, two, one]);
  expect(events.matching({ "#p": ["a", "b"] })).toEqual([three, two, one]);
  expect(events.matching({ kinds: [1], "#p": ["a"] })).toEqual([two, one]);
  expect(events.matching({ ids: [two.id, "unknown"], kinds: [1] })).toEqual([two]);
  expect(events.matching({ kinds: [1, 2], since: two.created_at, until: two.created_at })).toEqual([two]);
  expect(events.matching({ authors: ["somebody else"] })).toEqual([]);
  events.delete(two.id);
  expect(events.matching({ "#p": ["b"] })).toEqual([]);
});

test("with a file a relay still has everything after a restart, except what was deleted, expired or half written", () => {
  const file = join(folder, "relay.jsonl");
  const before = new StoredEvents(file);
  const [kept, deleted, expired] = [event(30_000, [["d", "x"]]), event(1), event(1, [["expiration", String(unixNow() - 1)]])];
  for (const each of [kept, deleted, expired]) before.set(each.id, each);
  before.delete(deleted.id);
  appendFileSync(file, '["cut o');

  const after = new StoredEvents(file);
  expect([...after.values()]).toEqual([kept]);
  expect(after.versionBefore(event(30_000, [["d", "x"]]))).toEqual(kept);
  const late = event(1);
  after.set(late.id, late);
  expect(new StoredEvents(file).size).toBe(2);
});
