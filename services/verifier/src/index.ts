import {
  createLookups,
  deriveIdentity,
  deriveKey,
  deriveOprfKeys,
  postJson,
  type Service,
  type ServiceContext,
  type ServiceDefinition,
} from "@vextr/server-kit";
import { publicKeyOf } from "@vextr/service-client/wire";
import { Attester } from "./attester";
import { loadConfig, type VerifierConfig } from "./config";
import { PhoneCodes } from "./phoneCodes";
import { Sessions } from "./sessions";
import { createSmsProvider } from "./sms";
import { Verification } from "./verification";

export type { VerifierConfig } from "./config";

/** Verifies phone numbers and npubs, and answers blind discovery lookups. Knows no contact circle key. */
export const verifier: ServiceDefinition<VerifierConfig> = {
  name: "vextr-verifier",
  loadConfig,
  create,
};

function create(config: VerifierConfig, context: ServiceContext): Service {
  const { domain, seed, sms } = config;
  const { rateLimits, ipHasher, metrics, clock } = context;
  const identity = deriveIdentity(seed);
  const oprfKeys = deriveOprfKeys(seed, ["tel/discovery/1", "nostr/discovery/1"]);
  const { routes, challenges, attestations, usedIds } = createLookups({
    config,
    context,
    oprfKeys,
    verifiers: new Map([[domain, publicKeyOf(identity)]]),
    offers: {
      attests: true,
      identifiers: sms ? ["tel", "nostr"] : ["nostr"],
      sms_countries: sms?.countries ?? [],
    },
  });
  const verification = new Verification(
    domain,
    challenges,
    new Sessions(deriveKey(seed, "session-encryption"), rateLimits, usedIds, clock),
    new Attester(domain, identity, oprfKeys, clock),
    attestations,
    sms &&
      new PhoneCodes(
        sms,
        createSmsProvider(sms),
        rateLimits,
        ipHasher,
        deriveKey(seed, "phone-counter"),
        metrics,
      ),
    clock,
  );
  routes
    .set("/v1/verify", postJson("verify", (body, ip) => verification.verify(body, ip)))
    .set("/v1/confirm", postJson("confirm", (body) => verification.confirm(body)))
    .set("/v1/renew", postJson("renew", (body) => verification.renew(body)));
  return { route: (path) => routes.get(path) };
}
