import { randomBytes } from "@noble/hashes/utils.js";
import type { Environment } from "@vextr/server-kit";
import { TestServer } from "@vextr/server-kit/testing";
import { publicKeyOf } from "@vextr/service-client/wire";
import { directory } from "../src";

/** The keys of two verifiers that every test directory accepts. */
export const [verifierKey, otherVerifierKey] = [randomBytes(32), randomBytes(32)];

export const createDirectory = (env: Environment = {}) =>
  new TestServer(directory, {
    DOMAIN: "directory.test",
    ACCEPTS: `verify.test=${publicKeyOf(verifierKey)},other.test=${publicKeyOf(otherVerifierKey)}`,
    ...env,
  });
