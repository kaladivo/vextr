import assert from "node:assert/strict";
import { test } from "node:test";
import { entryName } from "./entryName";

test("the name of an entry is always the same for an account and tells accounts apart", () => {
  const mine = entryName("vextr1lamp");
  assert.match(mine, /^Vextr [0-9A-F]{4}$/);
  assert.equal(entryName("vextr1lamp"), mine);
  assert.notEqual(entryName("vextr1river"), mine);
});
