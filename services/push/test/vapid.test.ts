import { expect, test } from "bun:test";
import { p256 } from "@noble/curves/nist.js";
import { HOUR } from "@vextr/server-kit";
import { randomBytes } from "@noble/hashes/utils.js";
import { Vapid } from "../src/vapid";

const parse = (header: string) => {
  const [, content = "", signature = "", key = ""] =
    /^vapid t=([\w-]+\.[\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(header) ?? [];
  const isValid = p256.verify(
    Buffer.from(signature, "base64url"),
    Buffer.from(content),
    Buffer.from(key, "base64url"),
    // Both halves of the possible signatures are valid here. We only make the lower ones.
    { lowS: false },
  );
  const claims = JSON.parse(Buffer.from(content.split(".")[1] ?? "", "base64url").toString());
  return { content, key, isValid, claims };
};

test("the example of RFC 8292", () => {
  const example = parse(
    "vapid t=eyJ0eXAiOiJKV1QiLCJhbGciOiJFUzI1NiJ9.eyJhdWQiOiJodHRwczovL3B1c2guZXhhbXBsZS5uZXQiLCJleHAiOjE0NTM1MjM3NjgsInN1YiI6Im1haWx0bzpwdXNoQGV4YW1wbGUuY29tIn0.i3CYb7t4xfxCDquptFOepC9GAu_HLGkMlMuCGSK2rpiUfnK9ojFwDXb1JrErtmysazNjjvW2L9OkSSHzvoD1oA, k=BA1Hxzyi1RUM1b5wjxsn7nGxAszw2u61m164i3MrAIxHF6YK5h4SDYic-dRuU_RCPCfA5aq9ojSwk5Y2EmClBPs",
  );
  expect(example.isValid).toBe(true);
  // The RFC does not have its private key, and signatures differ. Everything that is signed must not.
  const ours = parse(
    new Vapid(randomBytes(32)).sign({
      aud: "https://push.example.net",
      exp: 1453523768,
      sub: "mailto:push@example.com",
    }),
  );
  expect(ours.content).toBe(example.content);
  expect(ours.isValid).toBe(true);
});

test("a token is for one push server, stays the same for an hour and never lives over 24 hours", () => {
  const vapid = new Vapid(randomBytes(32));
  const now = 500_000 * HOUR;
  const at = (time: number) => vapid.authorization("https://ntfy.sh/up1?up=1", time);
  expect(parse(at(now))).toMatchObject({
    key: vapid.publicKey,
    isValid: true,
    claims: { aud: "https://ntfy.sh", exp: now + 12 * HOUR, sub: "https://vextr.app" },
  });
  expect(at(now + HOUR - 1)).toBe(at(now));
  expect(at(now + HOUR)).not.toBe(at(now));
});
