import { expect, test } from "bun:test";
import { DAY } from "@vextr/server-kit";
import {
  attestPhone,
  FAKE_CODE,
  newKey,
  newPhone,
  outcomes,
  phoneBatch,
} from "@vextr/server-kit/testing";
import { singleTag } from "@vextr/service-client/wire";
import { createVerifier } from "./createVerifier";

test("neither disk nor logs ever hold a number, a key, a hash or an IP", async () => {
  const node = createVerifier();
  const ip = "198.51.100.77";
  const client = await node.directoryClient(ip);
  const [phone, key, owner] = [newPhone(), newKey(), newKey()];
  const attestation = await attestPhone(client, phone, key);
  await client.verifyNostr(owner, [key]);
  await client.evaluate(phoneBatch(1, "discovery"), attestation, key);
  await outcomes([client.confirm("x", FAKE_CODE, [])]);
  const { session } = await client.verifyPhone(phone, [key]);
  await outcomes([client.confirm(session, "123456", [])]);

  const hash = singleTag(attestation, "hash") ?? "";
  const secrets = [phone.slice(5), key.pubkey, owner.pubkey, hash, ip];
  for (const secret of secrets) expect(node.written()).not.toContain(secret);
  await node.restart();
  expect(node.logs.join("")).toContain('"verify 200":3');
  for (const secret of secrets) expect(node.written()).not.toContain(secret);

  node.timeShift = 2 * DAY;
  node.cleanUp();
  expect(node.query("SELECT * FROM counters")).toEqual([]);
  expect(node.query("SELECT * FROM used_ids")).toEqual([]);
});
