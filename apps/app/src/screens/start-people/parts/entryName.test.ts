import assert from "node:assert/strict";
import { test } from "node:test";
import { entryName } from "./entryName";

test("the name of an entry is always the same for an account and tells accounts apart", () => {
  const mine = entryName(["lamp", "river"]);
  assert.match(mine, /^Vextr [0-9A-F]{4}$/);
  assert.equal(entryName(["lamp", "river"]), mine);
  assert.notEqual(entryName(["river", "lamp"]), mine);
});
