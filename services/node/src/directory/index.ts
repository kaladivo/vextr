import type { Database } from "bun:sqlite";
import type { Clock } from "../clock";
import type { DirectoryConfig } from "../config";
import { readJsonObject } from "../http/body";
import type { Handler, Route } from "../http/router";
import { deriveOprfKeys, type Keys, type OprfKeys } from "../keys";
import type { Metrics } from "../metrics";
import { toBase64 } from "../shared/encoding";
import { publicKeyOf } from "../shared/nostrEvent";
import {
  MAX_BATCH,
  MAX_KEYS,
  OPRF_SUITE,
  PROTOCOL_VERSION,
  type DirectoryDocument,
} from "../shared/protocol";
import { createSmsProvider } from "../sms";
import type { IpHasher } from "../store/ipHasher";
import { LookupQuotas } from "../store/lookupQuotas";
import type { RateLimits } from "../store/rateLimits";
import { UsedIds } from "../store/usedIds";
import { AttestationVerifier } from "./attestations";
import { ATTESTATION_LIFETIME, Attester, MAX_VERIFIED_AGE } from "./attester";
import { Challenges } from "./challenges";
import { Evaluation } from "./evaluation";
import { PhoneCodes } from "./phoneCodes";
import { Sessions } from "./sessions";
import { Verification } from "./verification";

export interface DirectoryServices {
  config: DirectoryConfig;
  seed: Uint8Array;
  keys: Keys;
  db: Database;
  rateLimits: RateLimits;
  ipHasher: IpHasher;
  metrics: Metrics;
  clock: Clock;
}

/** Path to route for everything served on the directory's domain. */
export function directoryRoutes(services: DirectoryServices): Map<string, Route> {
  const { config, seed, keys, db, rateLimits, ipHasher, metrics, clock } = services;
  const oprfKeys = deriveOprfKeys(seed, config.attests);
  const pubkey = publicKeyOf(keys.nostr);
  const usedIds = new UsedIds(db);
  const challenges = new Challenges(keys.challenge, usedIds, clock);
  const attesters = new Map(config.accepts);
  if (config.attests) attesters.set(config.domain, pubkey);
  const attestations = new AttestationVerifier(attesters, clock);
  const quotas = new LookupQuotas(db, clock, config.lookupQuota, config.lookupsPerWeek);
  const evaluation = new Evaluation(
    config,
    oprfKeys,
    challenges,
    attestations,
    quotas,
    usedIds,
    clock,
  );

  const document = describe(config, pubkey, attesters, oprfKeys);
  const routes = new Map<string, Route>([
    [
      "/.well-known/featherbook.json",
      {
        name: "featherbook.json",
        methods: {
          GET: () => Response.json(document, { headers: { "Cache-Control": "max-age=300" } }),
        },
      },
    ],
    ["/v1/challenge", post("challenge", () => Response.json(challenges.issue()))],
    [
      "/v1/evaluate",
      post(
        "evaluate",
        json((body) => evaluation.evaluate(body)),
      ),
    ],
  ]);
  if (!config.attests) return routes;

  const verification = new Verification(
    config,
    challenges,
    new Sessions(keys.session, rateLimits, usedIds, clock),
    new Attester(config.domain, keys.nostr, oprfKeys, clock),
    attestations,
    config.sms &&
      new PhoneCodes(
        config.sms,
        createSmsProvider(config.sms),
        rateLimits,
        ipHasher,
        keys.phoneCounter,
        metrics,
      ),
    clock,
  );
  return routes
    .set(
      "/v1/verify",
      post(
        "verify",
        json((body, ip) => verification.verify(body, ip)),
      ),
    )
    .set(
      "/v1/confirm",
      post(
        "confirm",
        json((body) => verification.confirm(body)),
      ),
    )
    .set(
      "/v1/renew",
      post(
        "renew",
        json((body) => verification.renew(body)),
      ),
    );
}

const post = (name: string, handler: Handler): Route => ({ name, methods: { POST: handler } });

const json =
  (respond: (body: Record<string, unknown>, ip: string) => object | Promise<object>): Handler =>
  async (request, ip) =>
    Response.json(await respond(await readJsonObject(request), ip));

const describe = (
  config: DirectoryConfig,
  pubkey: string,
  attesters: Map<string, string>,
  oprfKeys: OprfKeys,
): DirectoryDocument => ({
  version: PROTOCOL_VERSION,
  domain: config.domain,
  pubkey,
  api: `https://${config.domain}/v1`,
  attests: config.attests,
  accepts: Array.from(attesters, ([domain, attester]) => ({ domain, pubkey: attester })),
  identifiers: config.attests ? (config.sms ? ["tel", "nostr"] : ["nostr"]) : [],
  sms_countries: config.sms?.countries ?? [],
  oprf: {
    suite: OPRF_SUITE,
    mode: "voprf",
    keys: Object.fromEntries(
      Array.from(oprfKeys, ([name, pair]) => [name, toBase64(pair.publicKey)]),
    ),
  },
  lifetime: ATTESTATION_LIFETIME,
  max_verified_age: MAX_VERIFIED_AGE,
  max_keys: MAX_KEYS,
  max_batch: MAX_BATCH,
  relays: config.relays,
});
