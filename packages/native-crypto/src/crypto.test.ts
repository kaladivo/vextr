import { describe, expect, test } from "bun:test";
import { checks, runCheck } from "./dev";
import * as crypto from "./index";

describe("web entry", () => {
  for (const check of checks)
    test(check.name, async () => {
      expect(await runCheck(check, crypto)).toMatchObject({ passed: true });
    });
});
