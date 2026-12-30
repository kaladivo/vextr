import { TestServer } from "@vextr/server-kit/testing";
import type { Environment } from "@vextr/server-kit";
import { verifier } from "../src";

export const createVerifier = (env: Environment = {}, preludeUrl?: string) =>
  new TestServer(
    verifier,
    { DOMAIN: "verify.test", OTP_PROVIDER: "fake", ...env },
    ({ sms }) => {
      if (sms?.provider.type === "prelude" && preludeUrl) sms.provider.baseUrl = preludeUrl;
    },
  );
