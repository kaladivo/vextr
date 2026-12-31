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
import { Passes } from "./passes";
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
  const { db, rateLimits, ipHasher, metrics, clock } = context;
  const identity = deriveIdentity(seed);
  const oprfKeys = deriveOprfKeys(seed, ["tel/discovery/1", "nostr/discovery/1"]);
  const { routes, postSigned, attestations, identifiers, usedIds } = createLookups({
    config,
    context,
    oprfKeys,
    verifiers: new Map([[domain, publicKeyOf(identity)]]),
    offers: {
      attests: true,
      identifiers: sms ? ["tel", "nostr"] : ["nostr"],
      sms_countries: sms?.countries ?? [],
    },
    passKeys: () => passes.keys(),
  });
  const passes = new Passes({ attestations, identifiers, db, clock });
  const verification = new Verification({
    config,
    sessions: new Sessions(deriveKey(seed, "session-encryption"), rateLimits, usedIds, clock),
    attester: new Attester(domain, identity, oprfKeys, clock),
    attestations,
    identifiers,
    phoneCodes:
      sms &&
      new PhoneCodes(
        sms,
        createSmsProvider(sms),
        rateLimits,
        ipHasher,
        deriveKey(seed, "phone-counter"),
        metrics,
      ),
    rateLimits,
    ipHasher,
    db,
    clock,
  });
  routes
    .set("/v1/verify", postSigned("verify", (body, by, ip) => verification.verify(body, by, ip)))
    .set("/v1/confirm", postJson("confirm", (body) => verification.confirm(body)))
    .set("/v1/renew", postSigned("renew", (body, by) => verification.renew(body, by)))
    .set("/v1/pass", postSigned("pass", (body, by) => passes.sign(body, by)));
  return { route: (path) => routes.get(path) };
}
