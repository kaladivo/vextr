import { expect, test } from "bun:test";
import { ristretto255_oprf } from "@noble/curves/ed25519.js";
import { randomBytes } from "@noble/hashes/utils.js";
import { directory as directoryService } from "@vextr/directory";
import { attestPhone, codeOf, newKey, newPhone, TestServer } from "@vextr/server-kit/testing";
import { verifier } from "@vextr/verifier";
import {
  DirectoryClient,
  lookUpContacts,
  UntrustedAnswerError,
  type ContactLookup,
  type Fetch,
  type LookupSource,
  type Purpose,
  type Signer,
} from "../src";
import { singleTag, toBase64 } from "../src/wire";

/** Three operators: one verifies and never learns a circle, two hold a circle key and never see a number. */
const verifierServer = new TestServer(verifier, {
  DOMAIN: "verify.test",
  OTP_PROVIDER: "fake",
  SMS_PER_IP_HOUR: "100",
  SMS_PER_IP_DAY: "100",
});
const verifierClient = await verifierServer.directoryClient();
const { pubkey: verifierPubkey } = await verifierClient.info();
const createDirectory = (domain: string) =>
  new TestServer(directoryService, { DOMAIN: domain, ACCEPTS: `verify.test=${verifierPubkey}` });
const [first, second] = [createDirectory("one.test"), createDirectory("two.test")];
const [directory1, directory2] = [await first.directoryClient(), await second.directoryClient()];

const key = newKey();
const friend = newPhone();
const friendAttestation = await attestPhone(verifierClient, friend, newKey());
const attestation = await attestPhone(verifierClient, newPhone(), key);
const sources: LookupSource[] = [
  { directory: directory1, purposes: ["circle"], attestation, key },
  { directory: directory2, purposes: ["circle"], attestation, key },
  { directory: verifierClient, purposes: ["discovery"], attestation, key },
];

async function collect(chunks: AsyncIterable<ContactLookup[]>): Promise<ContactLookup[][]> {
  const all: ContactLookup[][] = [];
  for await (const chunk of chunks) all.push(chunk);
  return all;
}

test("one code by SMS is enough for both directories", async () => {
  const person = newKey();
  const own = await attestPhone(verifierClient, newPhone(), person);
  const codesSent = () =>
    verifierServer.query("SELECT sum(amount) AS n FROM counters WHERE key = 'sms:all'");
  const before = codesSent();
  const withOwn = sources.map((source) => ({ ...source, attestation: own, key: person }));
  const [[contact] = []] = await collect(lookUpContacts(withOwn, [friend]));
  expect(contact?.answers.map(({ domain }) => domain)).toEqual([
    "one.test",
    "two.test",
    "verify.test",
  ]);
  expect(codesSent()).toEqual(before);
  for (const client of [directory1, directory2])
    expect(await codeOf(client.verifyPhone(friend, [key]))).toBe("not_found");
});

test("contacts are looked up at all servers, in chunks", async () => {
  const contacts = [friend, ...Array.from({ length: 24 }, newPhone), friend];
  const chunks = await collect(lookUpContacts(sources, contacts, { chunkSize: 10 }));
  expect(chunks.map((chunk) => chunk.length)).toEqual([10, 10, 5]);

  const [one, two, discovery] = chunks[0]?.[0]?.answers ?? [];
  expect(chunks[0]?.[0]?.identifier).toBe(friend);
  expect(discovery).toEqual({
    domain: "verify.test",
    discoveryHash: singleTag(friendAttestation, "hash") ?? "",
  });
  expect(one).toEqual({ domain: "one.test", circleSecret: expect.any(Uint8Array) });
  expect(one?.circleSecret).toHaveLength(64);
  expect(two?.circleSecret).toHaveLength(64);
  expect(two?.circleSecret).not.toEqual(one?.circleSecret ?? new Uint8Array());
});

test("everybody who saved a number gets the same circle secrets", async () => {
  const otherKey = newKey();
  const otherAttestation = await attestPhone(verifierClient, newPhone(), otherKey);
  const others = sources.map((source) => ({
    ...source,
    key: otherKey,
    attestation: otherAttestation,
  }));
  expect(await collect(lookUpContacts(others, [friend]))).toEqual(
    await collect(lookUpContacts(sources, [friend])),
  );
});

test("the UI gets a turn while contacts are processed", async () => {
  const contacts = Array.from({ length: 100 }, newPhone);
  const chunks = lookUpContacts(sources, contacts, { sliceMs: 1 });
  let turns = 0;
  const timer = setInterval(() => turns++, 0);
  await collect(chunks);
  clearInterval(timer);
  expect(turns).toBeGreaterThan(20);
});

/** All sources for a new user, with requests that fail before or after they reach the server. */
async function withFailures(failing: (url: string) => "before" | "after" | undefined) {
  const ownKey = newKey();
  const ownAttestation = await attestPhone(verifierClient, newPhone(), ownKey);
  const servers = [first, second, verifierServer];
  return Promise.all(
    sources.map(async ({ directory: client, purposes }, index): Promise<LookupSource> => {
      const { domain, pubkey, oprf } = await client.info();
      const honest = servers[index]?.fetchFrom() ?? fetch;
      const lossy: Fetch = async (url, init) => {
        const when = failing(url);
        if (when === "before") throw new TypeError("Network request failed");
        const response = await honest(url, init);
        if (when === "after") throw new TypeError("Network request failed");
        return response;
      };
      const directoryClient = new DirectoryClient({
        domain,
        pubkey,
        oprfKeys: oprf.keys,
        fetch: lossy,
      });
      return { directory: directoryClient, purposes, attestation: ownAttestation, key: ownKey };
    }),
  );
}

async function remainingAt(source: LookupSource): Promise<number> {
  const { blinded } = ristretto255_oprf.voprf.blind(randomBytes(20));
  const { remaining } = await source.directory.evaluate(
    { scheme: "tel", purposes: source.purposes, blinded: [toBase64(blinded)] },
    source.attestation,
    source.key,
  );
  return remaining + 1;
}

test("a lookup goes on after lost answers without paying twice", async () => {
  let evaluations = 0;
  const lossy = await withFailures((url) =>
    url.endsWith("/evaluate") && [2, 3, 6].includes(++evaluations) ? "after" : undefined,
  );
  const contacts = Array.from({ length: 25 }, newPhone);
  const lookup = lookUpContacts(lossy, contacts, { chunkSize: 10 });
  const found: ContactLookup[] = [];
  let failures = 0;
  while (found.length < contacts.length) {
    try {
      for await (const chunk of lookup) found.push(...chunk);
    } catch {
      failures++;
    }
  }
  expect(failures).toBe(3);
  expect(found.map((contact) => contact.identifier)).toEqual(contacts);
  expect(found.map((contact) => contact.answers.length)).toEqual(contacts.map(() => 3));
  // Three chunks at three servers, plus the three lost answers.
  expect(evaluations).toBe(12);
  for (const source of lossy) expect(await remainingAt(source)).toBe(975);
});

test("no server charges while another is down", async () => {
  const halfDown = await withFailures((url) =>
    url.startsWith("https://two.test") ? "before" : undefined,
  );
  for (let attempt = 0; attempt < 3; attempt++)
    await expect(collect(lookUpContacts(halfDown, [newPhone()]))).rejects.toThrow("Network");
  for (const source of halfDown.filter(({ directory }) => directory.domain !== "two.test"))
    expect(await remainingAt(source)).toBe(1000);
});

test("a newcomer pays nothing while the verifier is over the daily limit", async () => {
  const createFull = async (domain: string) => {
    const env = { DOMAIN: domain, ACCEPTS: `verify.test=${verifierPubkey}`, NEW_NUMBERS_PER_DAY: "1" };
    return new TestServer(directoryService, env).directoryClient();
  };
  const [full1, full2] = [await createFull("full1.test"), await createFull("full2.test")];
  const lookUpAs = async (person: Signer) => {
    const own = await attestPhone(verifierClient, newPhone(), person);
    const at = (client: DirectoryClient, purpose: Purpose): LookupSource => ({
      directory: client,
      purposes: [purpose],
      attestation: own,
      key: person,
    });
    const all = [at(full1, "circle"), at(full2, "circle"), at(verifierClient, "discovery")];
    return { atVerifier: all[2], lookup: () => collect(lookUpContacts(all, [friend])) };
  };
  await (await lookUpAs(newKey())).lookup();

  const { atVerifier, lookup } = await lookUpAs(newKey());
  for (let attempt = 0; attempt < 3; attempt++)
    expect(await codeOf(lookup())).toBe("verifier_daily_limit");
  expect(atVerifier && (await remainingAt(atVerifier))).toBe(1000);
});

test("a directory that lies about its keys or its results is caught", async () => {
  const { oprf } = await directory2.info();
  const otherKeys = (await directory1.info()).oprf.keys;
  const honest = second.fetchFrom();
  const address = { domain: "two.test", fetch: honest };
  const wrongPin = new DirectoryClient({
    ...address,
    pubkey: verifierPubkey,
    oprfKeys: oprf.keys,
  });
  await expect(wrongPin.info()).rejects.toThrow(UntrustedAnswerError);

  const swapElements: Fetch = async (url, init) => {
    const response = await honest(url, init);
    if (!url.endsWith("/evaluate") || !response.ok) return response;
    const body = (await response.json()) as { results: { circle: { evaluated: string[] } } };
    body.results.circle.evaluated.reverse();
    return Response.json(body);
  };
  const { pubkey: pubkey2 } = await directory2.info();
  const liars = [
    new DirectoryClient({ ...address, pubkey: pubkey2, oprfKeys: otherKeys }),
    new DirectoryClient({
      ...address,
      pubkey: pubkey2,
      oprfKeys: oprf.keys,
      fetch: swapElements,
    }),
  ];
  for (const directory of liars) {
    const lookup = lookUpContacts(
      [{ directory, purposes: ["circle"], attestation, key }],
      [newPhone(), newPhone()],
    );
    await expect(collect(lookup)).rejects.toThrow(UntrustedAnswerError);
  }
});

test("contacts of mixed or unknown schemes are a programming error", async () => {
  const mixed = [friend, `nostr:${key.pubkey}`];
  expect(() => lookUpContacts(sources, mixed)).toThrow(TypeError);
  expect(() => lookUpContacts(sources, ["601 000 000"])).toThrow(TypeError);
  expect(await collect(lookUpContacts(sources, []))).toEqual([]);
});

test("a phone with a wrong clock can confirm its number", async () => {
  verifierServer.timeShift = 5 * 3600;
  try {
    const event = await attestPhone(verifierClient, newPhone(), newKey());
    expect(Math.abs((await verifierClient.time()) - event.created_at)).toBeLessThan(5);
  } finally {
    verifierServer.timeShift = 0;
  }
});
