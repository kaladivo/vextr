/**
 * Not part of `bun test`. Run `bun test/net/live.ts`.
 * Throwaway keys, random content, ten minutes of life, at most 20 events per relay.
 */
import { base64 } from "@scure/base";
import {
  connectBunker,
  createPool,
  DAY,
  DEFAULT_ROLES,
  fitsMarket,
  MINUTE,
  nobleSecp,
  parseBunkerUri,
  probeRelay,
  subscribeInbox,
  subscribeWraps,
  unixNow,
  type Hex,
  type NostrEvent,
} from "../../src/index";
import { signEvent } from "../../src/event";
import { randomBytes } from "../../src/secp";
import { startFakeSigner } from "../signer/fake-signer";
import { until } from "./fake-relay";
import { memoryCursor, newKey, sources } from "./fixtures";

const relays = [...new Set([...DEFAULT_ROLES.inbox, ...DEFAULT_ROLES.market])];
const sent = new Map(relays.map((relay) => [relay, 0]));

const realSend = WebSocket.prototype.send;
WebSocket.prototype.send = function (data) {
  const url = this.url.replace(/\/$/, "");
  if (/^\["(EVENT|AUTH)"/.test(String(data))) sent.set(url, (sent.get(url) ?? 0) + 1);
  realSend.call(this, data);
};

function wrap(to: Hex, createdAt = unixNow()): NostrEvent {
  const tags = [["p", to], ["expiration", String(unixNow() + 10 * MINUTE)]];
  return signEvent(nobleSecp, { kind: 1059, created_at: createdAt, tags, content: base64.encode(randomBytes(300)) }, newKey());
}

const probes = await Promise.all(relays.map((relay) => probeRelay(nobleSecp, relay)));
for (const { info, checkedAt: _, ...probe } of probes) {
  console.log("probe", JSON.stringify({ ...probe, software: info?.software.split("/").at(-1) }));
}
const roles = DEFAULT_ROLES;
console.log("fit the market", probes.filter(fitsMarket).map(({ relay }) => relay).join(", "));

const limitsOf = (relay: string) => probes.find((probe) => probe.relay === relay)?.limits;
const reading = createPool({ secp: nobleSecp, limitsOf, onError: (error) => console.log("error", error) });
const writing = createPool({ secp: nobleSecp, limitsOf });
const problem = (relay: string, reason: string) => console.log("problem", relay, reason);

for (const { name, list } of [{ name: "inbox", list: roles.inbox }, { name: "market", list: roles.market }]) {
  const key = newKey();
  const received: { id: Hex; relay: string }[] = [];
  const cursor = memoryCursor();
  const options = { cursor, onProblem: problem, onEvent: ({ id }: NostrEvent, relay: string) => received.push({ id, relay }) };
  const publish = async (event: NostrEvent) => {
    const results = await Promise.all(writing.publish(list, event, { lane: name === "inbox" ? "discovery" : "market" }));
    console.log(name, "publish", results.map(({ relay, status, reason }) => `${relay} ${status} ${reason}`.trim()).join(", "));
  };
  const has = (event: NostrEvent) => received.some(({ id }) => id === event.id);

  const [before, live, missed] = [wrap(key.pk, unixNow() - DAY), wrap(key.pk), wrap(key.pk, unixNow() - 2 * DAY)];
  await publish(before);
  if (name === "inbox") subscribeInbox(reading, key, list, options);
  else subscribeWraps(reading, sources([key.pk, ...Array.from({ length: 250 }, () => newKey().pk)], list), options);
  await until(() => list.every((relay) => cursor.get(relay, key.pk) !== undefined), 10_000);
  console.log(name, "stored event received", has(before));
  await publish(live);
  await until(() => has(live), 10_000);
  console.log(name, "live event received", has(live));
  reading.pause();
  await publish(missed);
  reading.resume();
  await until(() => has(missed), 10_000);
  console.log(name, "event dated two days back received after a pause", has(missed), "| delivered", received.length, "of 3");
}

const [signerRelay] = roles.market;
if (signerRelay) {
  const remote = await startFakeSigner({ url: signerRelay });
  const bunker = parseBunkerUri(remote.bunker("secret"));
  if (!bunker) throw new Error("bunker");
  const started = Date.now();
  const signer = await connectBunker(bunker, { secp: nobleSecp, pool: reading, onSession: () => {} });
  const event = await signer.signEvent({ kind: 27235, created_at: unixNow(), tags: [], content: "" });
  console.log("nip46 over", signerRelay, "user key matches", signer.publicKey === remote.user && event.pubkey === remote.user, `${Date.now() - started} ms`);
  signer.close();
  remote.close();
}

for (const { relay, lane, state, authenticated, synced, subscriptions, lastError } of reading.status()) {
  console.log("status", JSON.stringify({ relay, lane, state, authenticated, synced, subscriptions, lastError }));
}
reading.close();
writing.close();
console.log("events sent", JSON.stringify(Object.fromEntries(sent)));
