import { expect, test } from "bun:test";
import {
  DirectoryClient,
  lookUpContacts,
  UntrustedAnswerError,
  type ContactLookup,
  type Fetch,
  type LookupSource,
} from "../src/client";
import { ristretto255_oprf } from "@noble/curves/ed25519.js";
import { randomBytes } from "@noble/hashes/utils.js";
import { toBase64 } from "../src/shared/encoding";
import { singleTag } from "../src/shared/nostrEvent";
import { attestPhone, codeOf, newKey, newPhone } from "./support/clients";
import { TestNode } from "./support/node";

const first = new TestNode();
const directory1 = await first.directoryClient();
const { pubkey } = await directory1.info();
const second = new TestNode({
  env: {
    DIRECTORY_DOMAIN: "verify2.test",
    MEDIA_DOMAIN: "",
    ATTESTS: "false",
    OTP_PROVIDER: "",
    ACCEPTS: `verify.test=${pubkey}`,
  },
});
const directory2 = await second.directoryClient();

const key = newKey();
const friend = newPhone();
const friendAttestation = await attestPhone(directory1, friend, newKey());
const attestation = await attestPhone(directory1, newPhone(), key);
const sources: LookupSource[] = [
  { directory: directory1, purposes: ["discovery", "circle"], attestation, key },
  { directory: directory2, purposes: ["circle"], attestation, key },
];

async function collect(chunks: AsyncIterable<ContactLookup[]>): Promise<ContactLookup[][]> {
  const all: ContactLookup[][] = [];
  for await (const chunk of chunks) all.push(chunk);
  return all;
}

test("the second directory only evaluates", async () => {
  const document = await directory2.info();
  expect(document).toMatchObject({ attests: false, identifiers: [], sms_countries: [] });
  expect(document.accepts).toEqual([{ domain: "verify.test", pubkey }]);
  expect(Object.keys(document.oprf.keys)).toEqual(["tel/circle/1"]);
  expect(await codeOf(directory2.verifyPhone(friend, [key]))).toBe("not_found");
});

test("contacts are looked up at both directories, in chunks", async () => {
  const contacts = [friend, ...Array.from({ length: 24 }, newPhone), friend];
  const chunks = await collect(lookUpContacts(sources, contacts, { chunkSize: 10 }));
  expect(chunks.map((chunk) => chunk.length)).toEqual([10, 10, 5]);

  const [one, two] = chunks[0]?.[0]?.answers ?? [];
  expect(chunks[0]?.[0]?.identifier).toBe(friend);
  expect(one?.discoveryHash).toBe(singleTag(friendAttestation, "hash"));
  expect(one?.circleSecret).toHaveLength(64);
  expect(two).toEqual({ domain: "verify2.test", circleSecret: expect.any(Uint8Array) });
  expect(two?.circleSecret).not.toEqual(one?.circleSecret ?? new Uint8Array());
});

test("everybody who saved a number gets the same circle secrets", async () => {
  const otherKey = newKey();
  const otherAttestation = await attestPhone(directory1, newPhone(), otherKey);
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

/** Both sources for a new user, with requests that fail before or after they reach the server. */
async function withFailures(failing: (url: string) => "before" | "after" | undefined) {
  const fetchFrom = (node: TestNode): Fetch => {
    const fetch = node.fetchFrom();
    return async (url, init) => {
      const when = failing(url);
      if (when === "before") throw new TypeError("Network request failed");
      const response = await fetch(url, init);
      if (when === "after") throw new TypeError("Network request failed");
      return response;
    };
  };
  const ownKey = newKey();
  const ownAttestation = await attestPhone(directory1, newPhone(), ownKey);
  const source = async (node: TestNode, { purposes, directory }: LookupSource) => {
    const info = await directory.info();
    const options = {
      domain: info.domain,
      pubkey: info.pubkey,
      oprfKeys: info.oprf.keys,
      fetch: fetchFrom(node),
    };
    return {
      directory: new DirectoryClient(options),
      purposes,
      attestation: ownAttestation,
      key: ownKey,
    };
  };
  const [one, two] = sources;
  if (!one || !two) throw new Error("two sources expected");
  return [await source(first, one), await source(second, two)] as const;
}

async function remainingAt(source: LookupSource): Promise<number> {
  const { blinded } = ristretto255_oprf.voprf.blind(randomBytes(20));
  const { remaining } = await source.directory.evaluate(
    { scheme: "tel", purposes: ["circle"], blinded: [toBase64(blinded)] },
    source.attestation,
    source.key,
  );
  return remaining + 1;
}

test("a lookup goes on after lost answers without paying twice", async () => {
  let evaluations = 0;
  const lossy = await withFailures((url) =>
    url.endsWith("/evaluate") && [2, 3, 5].includes(++evaluations) ? "after" : undefined,
  );
  const contacts = Array.from({ length: 25 }, newPhone);
  const lookup = lookUpContacts([...lossy], contacts, { chunkSize: 10 });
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
  expect(found.map((contact) => contact.answers.length)).toEqual(contacts.map(() => 2));
  // Three chunks at two directories, plus the three lost answers.
  expect(evaluations).toBe(9);
  expect(await remainingAt(lossy[0])).toBe(975);
  expect(await remainingAt(lossy[1])).toBe(975);
});

test("no directory charges while another is down", async () => {
  const halfDown = await withFailures((url) =>
    url.startsWith("https://verify2.test") ? "before" : undefined,
  );
  for (let attempt = 0; attempt < 3; attempt++)
    await expect(collect(lookUpContacts([...halfDown], [newPhone()]))).rejects.toThrow("Network");
  expect(await remainingAt(halfDown[0])).toBe(1000);
});

test("a directory that lies about its keys or its results is caught", async () => {
  const { oprf } = await directory2.info();
  const otherKeys = (await directory1.info()).oprf.keys;
  const honest = second.fetchFrom();
  const address = { domain: "verify2.test", fetch: honest };
  const wrongPin = new DirectoryClient({ ...address, pubkey, oprfKeys: oprf.keys });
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
