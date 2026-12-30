import { expect, test } from "bun:test";
import { runCryptoSelfCheck } from "./cryptoSelfCheck";

test("the runtime can sign, verify and encrypt nostr events", () => {
  expect(runCryptoSelfCheck).not.toThrow();
});
