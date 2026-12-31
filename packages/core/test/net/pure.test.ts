import { describe, expect, test } from "bun:test";
import { allowLocalServers, fitsMarket, parseRelayUrl, type RelayProbe } from "../../src/index";
import { matchesFilter, splitFilter } from "../../src/net/filter";
import { parseRelayInfo } from "../../src/net/info";
import { parseRelayMessage } from "../../src/net/message";
import { classifyReason } from "../../src/net/reason";
import { addToPage, isCrowded, nextPage, startPage } from "../../src/net/sync";
import { readWebUrl } from "../../src/net/url";
import { wrapRequests } from "../../src/net/wraps";
import { memoryCursor, newKey, wrapTo } from "./helpers";

test("servers on this machine are out of reach for strangers, except in tests", () => {
  const local = ["ws://localhost:80", "ws://127.0.0.1:9222/devtools"];
  const page = "http://127.0.0.1:8080/api/shutdown?confirm=1";
  allowLocalServers(null);
  expect(local.map(parseRelayUrl)).toEqual([null, null]);
  expect(() => readWebUrl(page)).toThrow("url");
  allowLocalServers("192.168.1.5");
  expect(parseRelayUrl("ws://192.168.1.5:4700")).toBe("ws://192.168.1.5:4700");
  expect(parseRelayUrl("ws://192.168.1.6:4700")).toBeNull();
  allowLocalServers();
  expect(parseRelayUrl("ws://192.168.1.5:4700")).toBeNull();
  expect(local.map(parseRelayUrl)).toEqual(["ws://localhost", "ws://127.0.0.1:9222/devtools"]);
  expect(readWebUrl(page)).toBe(page);
  for (const bad of ["http://photos.example/a", "ftp://localhost/a", "https://", "https://a.example/b c"]) {
    expect(() => readWebUrl(bad)).toThrow("url");
  }
});

test("relay urls are normalised and only safe ones pass", () => {
  expect(parseRelayUrl(" WSS://Nos.LOL:443/ ")).toBe("wss://nos.lol");
  expect(parseRelayUrl("wss://a.b/path/?x=1#y")).toBe("wss://a.b/path?x=1");
  for (const bad of ["ws://nos.lol", "https://nos.lol", "wss://u:p@nos.lol", "nos.lol", "", 5, null, `wss://${"a".repeat(300)}`]) {
    expect(parseRelayUrl(bad)).toBeNull();
  }
});

test("reasons are understood wherever the marker stands", () => {
  expect(classifyReason("ERROR: auth-required: log in")).toBe("auth");
  expect(classifyReason("auth-required: x")).toBe("auth");
  expect(classifyReason("rate-limited: slow")).toBe("rate");
  expect(classifyReason("duplicate: have it")).toBe("duplicate");
  expect(classifyReason("ERROR: blocked: no")).toBe("permanent");
  expect(classifyReason("error: database")).toBe("transient");
  expect(classifyReason("")).toBe("transient");
});

describe("messages", () => {
  test("reads the known ones", () => {
    const event = wrapTo(newKey().pk);
    expect(parseRelayMessage(JSON.stringify(["EVENT", "s", event]))).toEqual({ type: "event", sub: "s", event });
    expect(parseRelayMessage('["EOSE","s",["finish",3]]')).toEqual({ type: "eose", sub: "s", hints: ["finish"] });
    expect(parseRelayMessage('["CLOSED","s","rate-limited: x","2500"]')).toMatchObject({ waitMs: 2500 });
    expect(parseRelayMessage('["CLOSED","s","rate-limited: x","999999999"]')).toMatchObject({ waitMs: 60_000 });
    expect(parseRelayMessage('["COUNT","s",{}]')).toEqual({ type: "unknown" });
    expect(parseRelayMessage(JSON.stringify(["NOTICE", `a\u0000\u202eb${"x".repeat(900)}`]))).toMatchObject({ type: "notice" });
  });
  test("rejects broken ones", () => {
    for (const bad of ["", "{", "null", "{}", '["EVENT","s"]', '["EVENT","s",{"id":1}]', '["OK","x",true,""]', '["AUTH"]', `[${"[".repeat(5000)}`]) {
      expect(parseRelayMessage(bad)).toBeNull();
    }
  });
});

describe("filters", () => {
  const keys = Array.from({ length: 450 }, (_, i) => String(i).padStart(64, "0"));
  test("split by the number of keys", () => {
    const chunks = splitFilter({ kinds: [1059], "#p": keys, since: 5 }, 200);
    expect(chunks.map((chunk) => chunk["#p"]?.length)).toEqual([200, 200, 50]);
    expect(chunks.every((chunk) => chunk.since === 5 && chunk.kinds?.[0] === 1059)).toBe(true);
    expect(chunks.flatMap((chunk) => chunk["#p"] ?? [])).toEqual(keys);
  });
  test("counts all lists together and never sends an empty one", () => {
    const chunks = splitFilter({ authors: keys.slice(0, 50), "#d": keys }, 200);
    expect(chunks.every((chunk) => (chunk.authors?.length ?? 0) + (chunk["#d"]?.length ?? 0) <= 200)).toBe(true);
    expect(splitFilter({ kinds: [1], "#p": [] }, 200)).toEqual([]);
    expect(splitFilter({ kinds: [1] }, 200)).toEqual([{ kinds: [1] }]);
  });
  test("match like a relay does", () => {
    const { pk } = newKey();
    const event = wrapTo(pk, 100);
    expect(matchesFilter({ kinds: [1059], "#p": [pk], since: 100, until: 100 }, event)).toBe(true);
    expect(matchesFilter({ "#p": [newKey().pk] }, event)).toBe(false);
    expect(matchesFilter({ since: 101 }, event)).toBe(false);
    expect(matchesFilter({ authors: [event.pubkey], ids: [event.id] }, event)).toBe(true);
  });
});

test("paging steps below a second only after asking for it once more", () => {
  const limits = { maxMessageLength: 65536, maxSubscriptions: 20 };
  const event = wrapTo(newKey().pk, 50);
  const first = startPage({ kinds: [1059], limit: 1, since: 10 });
  addToPage(first, event);
  expect(nextPage(first, [], limits)).toMatchObject({ until: 50, since: 10 });
  expect(nextPage(first, ["finish"], limits)).toBeNull();
  const same = startPage({ limit: 1, until: 50 });
  addToPage(same, event);
  expect(nextPage(same, [], limits)).toMatchObject({ until: 49 });
  expect([first, same].map(isCrowded)).toEqual([false, true]);
  const short = startPage({ limit: 100 });
  addToPage(short, event);
  expect(nextPage(short, [], { ...limits, maxLimit: 100 })).toBeNull();
  expect(nextPage(short, [], limits)).not.toBeNull();
  expect(nextPage(startPage({}), [], limits)).toBeNull();
});

test("relay info with nonsense limits falls back to safe ones", () => {
  const info = parseRelayInfo('{"name":5,"supported_nips":[1,"x"],"limitation":{"max_limit":-1,"max_subscriptions":"9"}}');
  expect(info).toEqual({
    name: "", software: "", supportedNips: [1],
    limits: { maxMessageLength: 65536, maxSubscriptions: 20, maxLimit: undefined },
  });
  expect(parseRelayInfo("[]")).toBeNull();
});

test("new keys get their own request and known keys start two days back", () => {
  const cursor = memoryCursor();
  for (const [key, at] of [["a", 1_000_000], ["b", 900_000], ["f", 99_999_999_999]] as const) {
    cursor.set("r", key, { at, missingBefore: null });
  }
  const requests = wrapRequests("r", ["a", "b", "c", "f"], cursor, 500_000);
  expect(requests.map(({ filter }) => [filter["#p"], filter.since])).toEqual([
    [["c"], 500_000 - 176_400],
    [["a", "b", "f"], 900_000 - 176_400],
  ]);
});

const probe = (access: "open" | "gated" | "broken", recipientCanDelete = false): RelayProbe => ({
  relay: "a", access, usable: true, checkedAt: 0, info: null, recipientCanDelete, latencyMs: 1,
  limits: { maxMessageLength: 1, maxSubscriptions: 1 },
});

test("only an open relay where readers cannot delete carries the market", () => {
  const probes = [probe("open"), probe("open", true), probe("gated"), probe("gated", true), probe("broken")];
  expect(probes.map(fitsMarket)).toEqual([true, false, false, false, false]);
});
