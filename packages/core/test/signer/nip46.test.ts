import { describe, expect, test } from "bun:test";
import { decrypt, getConversationKey } from "nostr-tools/nip44";
import { generateSecretKey } from "nostr-tools/pure";
import {
  connectBunker,
  nobleSecp,
  parseBunkerUri,
  parseNip46Session,
  resumeNip46,
  startNostrConnect,
  type BunkerUri,
  type Nip46Options,
  type Nip46Session,
} from "../../src/index";
import { verifyEvent } from "../../src/event";
import { createRpc } from "../../src/signer/nip46-rpc";
import { until } from "../net/fake-relay";
import { newKey, pool, relay } from "../net/helpers";
import { startFakeSigner } from "./fake-signer";

const template = { kind: 27235, created_at: 1_700_000_000, tags: [["challenge", "x"]], content: "" };

function bunkerOf(uri: string): BunkerUri {
  const bunker = parseBunkerUri(uri);
  if (!bunker) throw new Error("bad uri");
  return bunker;
}

function setup(more: Partial<Nip46Options> = {}) {
  const sessions: Nip46Session[] = [];
  const running = pool();
  const options: Nip46Options = { secp: nobleSecp, pool: running, onSession: (session) => sessions.push(session), ...more };
  return { sessions, options, running };
}

test("bunker links are parsed strictly", () => {
  const { pk } = newKey();
  expect(parseBunkerUri(`bunker://${pk}?relay=wss%3A%2F%2Fa.b%2F&relay=http://x&relay=wss://c.d&secret=s%201`)).toEqual({
    signer: pk, relays: ["wss://a.b", "wss://c.d"], secret: "s 1",
  });
  for (const bad of ["", `bunker://${pk}`, `bunker://${pk}?relay=http://x`, `nostrconnect://${pk}?relay=wss://a.b`, "bunker://xyz?relay=wss://a.b", null]) {
    expect(parseBunkerUri(bad)).toBeNull();
  }
});

test("bunker: connects, asks for little, signs and encrypts", async () => {
  const target = relay();
  const remote = await startFakeSigner(target);
  const { options, sessions } = setup();
  const signer = await connectBunker(bunkerOf(remote.bunker("s3cret")), options);
  expect(signer.publicKey).toBe(remote.user);
  expect(signer.publicKey).not.toBe(remote.signer);
  expect(remote.requests.map(({ method }) => method)).toEqual(["connect", "switch_relays", "get_public_key"]);
  expect(remote.requests[0]?.params).toEqual([
    remote.signer, "s3cret", "sign_event:27235,nip44_encrypt,nip44_decrypt", '{"name":"Nostr client"}',
  ]);
  const event = await signer.signEvent(template);
  expect(verifyEvent(nobleSecp, event)).toBe(true);
  expect(event).toMatchObject({ ...template, pubkey: remote.user });
  const peerKey = generateSecretKey();
  const peer = nobleSecp.publicKey(peerKey).toHex();
  const payload = await signer.nip44Encrypt(peer, "hello");
  expect(decrypt(payload, getConversationKey(peerKey, remote.user))).toBe("hello");
  expect(await signer.nip44Decrypt(peer, payload)).toBe("hello");

  // Saved, stored as JSON, and used again after a restart.
  signer.close();
  const saved = parseNip46Session(JSON.parse(JSON.stringify(sessions.at(-1))));
  if (!saved) throw new Error("session");
  const resumed = resumeNip46(saved, setup().options);
  expect(resumed.publicKey).toBe(remote.user);
  expect((await resumed.signEvent(template)).id).toBe(event.id);
  expect(remote.requests.filter(({ method }) => method === "connect").length).toBe(1);
  await resumed.logout();
  expect(remote.requests.at(-1)?.method).toBe("logout");
  expect(resumed.signEvent(template)).rejects.toMatchObject({ code: "closed" });
  expect(parseNip46Session({ ...saved, clientSecret: "0".repeat(64) })).toBeNull();
  expect(parseNip46Session({ ...saved, relays: ["http://x"] })).toBeNull();
});

describe("nostrconnect", () => {
  test("accepts only who knows the secret", async () => {
    const target = relay();
    const { options } = setup();
    const flow = startNostrConnect([target.url], options);
    const uri = new URL(flow.uri);
    expect([...uri.searchParams.keys()].toSorted()).toEqual(["name", "perms", "relay", "secret"]);
    expect(flow.uri).toContain("name=Nostr%20client");
    const secret = uri.searchParams.get("secret") ?? "";
    const attacker = await startFakeSigner(target);
    const remote = await startFakeSigner(target);
    attacker.send(uri.host, { id: "1", result: "ack" });
    attacker.send(uri.host, { id: "1", result: "wrong" });
    await Bun.sleep(30);
    remote.send(uri.host, { id: "2", result: secret });
    const signer = await flow.signer;
    expect(signer.publicKey).toBe(remote.user);
    expect(attacker.requests).toEqual([]);
  });

  test("can be cancelled and times out", async () => {
    const target = relay();
    const flow = startNostrConnect([target.url], setup().options);
    flow.cancel();
    expect(flow.signer).rejects.toMatchObject({ code: "closed" });
    await expect(startNostrConnect([target.url], setup().options, 30).signer).rejects.toMatchObject({ code: "timeout" });
  });
});

test("shows an auth_url once and waits for the real answer", async () => {
  const target = relay();
  const urls: string[] = [];
  const remote = await startFakeSigner(target, ({ method }, reply) => {
    if (method !== "connect") return undefined;
    reply({ result: "auth_url", error: "https://signer.example/confirm" });
    reply({ result: "auth_url", error: "https://signer.example/confirm" });
    setTimeout(() => reply({ result: "ack" }), 50);
    return "silent";
  });
  const signer = await connectBunker(bunkerOf(remote.bunker()), setup({ onAuthUrl: (url) => urls.push(url) }).options);
  expect(signer.publicKey).toBe(remote.user);
  expect(urls).toEqual(["https://signer.example/confirm"]);

  const evil = await startFakeSigner(target, () => ({ result: "auth_url", error: "javascript:alert(1)" }));
  await expect(connectBunker(bunkerOf(evil.bunker()), setup({ onAuthUrl: (url) => urls.push(url) }).options)).rejects.toMatchObject({ code: "unsupported" });
  expect(urls.length).toBe(1);
});

test("moves to the signer's relays, at connect and after a restart", async () => {
  const [first, second, third] = [relay(), relay(), relay()];
  let wanted = [second.url];
  const override = ({ method }: { method: string }) => (method === "switch_relays" ? { result: JSON.stringify(wanted) } : undefined);
  const remote = await startFakeSigner(first, override);
  // The same signer listens on the other relays too: a bridge copies its traffic.
  for (const other of [second, third]) bridge(first, other);
  const { options, sessions } = setup();
  const signer = await connectBunker(bunkerOf(remote.bunker()), options);
  expect(sessions.at(-1)?.relays).toEqual([second.url]);
  expect((await signer.signEvent(template)).pubkey).toBe(remote.user);
  expect(second.log.some(({ message }) => message[0] === "EVENT")).toBe(true);

  wanted = [third.url];
  const later = setup();
  const [saved] = sessions;
  if (!saved) throw new Error("session");
  await resumeNip46(saved, later.options).signEvent(template);
  await until(() => later.sessions.length === 1);
  expect(later.sessions[0]?.relays).toEqual([third.url]);
});

function bridge(a: ReturnType<typeof relay>, b: ReturnType<typeof relay>) {
  const seen = new Set<string>();
  const copy = (from: typeof a, to: typeof a) => {
    const socket = new WebSocket(from.url);
    socket.addEventListener("open", () => socket.send(JSON.stringify(["REQ", "bridge", { kinds: [24133] }])));
    socket.addEventListener("message", ({ data }) => {
      const [verb, , event] = JSON.parse(String(data));
      if (verb !== "EVENT" || seen.has(event.id)) return;
      seen.add(event.id);
      to.store(event);
    });
  };
  copy(a, b);
  copy(b, a);
}

test("reports refusals, wrong answers and silence", async () => {
  const target = relay();
  const other = newKey();
  let mode = "";
  const remote = await startFakeSigner(target, ({ method }) => {
    if (method !== "sign_event") return undefined;
    if (mode === "refuse") return { error: "user \u0000said no" };
    if (mode === "garbage") return { result: "{" };
    if (mode === "silent") return "silent";
    return { result: JSON.stringify({ ...template, pubkey: other.pk, id: "0".repeat(64), sig: "0".repeat(128) }) };
  });
  const signer = await connectBunker(bunkerOf(remote.bunker()), setup().options);
  mode = "refuse";
  await expect(signer.signEvent(template)).rejects.toMatchObject({ code: "refused", message: "user said no" });
  mode = "garbage";
  await expect(signer.signEvent(template)).rejects.toMatchObject({ code: "invalid" });
  mode = "other event";
  await expect(signer.signEvent(template)).rejects.toMatchObject({ code: "invalid" });
  mode = "silent";
  const waiting = signer.signEvent(template);
  await Bun.sleep(30);
  signer.close();
  await expect(waiting).rejects.toMatchObject({ code: "closed" });
});

test("a wrong secret in the answer and dead relays fail", async () => {
  const target = relay();
  const remote = await startFakeSigner(target, ({ method }) => (method === "connect" ? { result: "other" } : undefined));
  await expect(connectBunker(bunkerOf(remote.bunker("s")), setup().options)).rejects.toMatchObject({ code: "invalid" });
  const deaf = relay({ onEvent: (socket, event) => (deaf.send(socket, "OK", event.id, false, "blocked: kind"), true) });
  await expect(connectBunker({ signer: remote.signer, relays: [deaf.url] }, setup().options)).rejects.toMatchObject({ code: "unreachable" });
  const dead = relay();
  await dead.stop();
  await expect(connectBunker({ signer: remote.signer, relays: [dead.url] }, setup().options)).rejects.toMatchObject({ code: "unreachable" });
}, 10_000);

test("an answer given while the app was in the background still arrives", async () => {
  const target = relay();
  let reply!: () => void;
  const remote = await startFakeSigner(target, ({ method }, send) => {
    if (method !== "sign_event") return undefined;
    reply = () => send({ error: "late answer" });
    return "silent";
  });
  const { options, running } = setup();
  const signer = await connectBunker(bunkerOf(remote.bunker()), options);
  const waiting = signer.signEvent(template);
  await until(() => remote.requests.at(-1)?.method === "sign_event");
  await Bun.sleep(20);
  running.pause();
  target.keepEphemeral = true;
  reply();
  await Bun.sleep(30);
  running.resume();
  await expect(waiting).rejects.toMatchObject({ message: "late answer" });
});

test("the time in the signer app does not count", async () => {
  const target = relay();
  const answers: (() => void)[] = [];
  const remote = await startFakeSigner(target, (_, reply) => {
    answers.push(() => reply({ result: "ack" }));
    return "silent";
  });
  const running = pool();
  const rpc = createRpc({ secp: nobleSecp, pool: running, client: newKey(), signer: remote.signer, relays: [target.url] });
  const started = Date.now();
  await expect(rpc.request("ping", [], 150)).rejects.toMatchObject({ code: "timeout" });
  expect(Date.now() - started).toBeLessThan(400);
  const waiting = rpc.request("ping", [], 150);
  await until(() => answers.length === 2);
  running.pause();
  target.keepEphemeral = true;
  await Bun.sleep(300);
  answers[1]?.();
  running.resume();
  expect(await waiting).toBe("ack");
  rpc.close();
});
