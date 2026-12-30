import {
  MAX_BATCH,
  MAX_KEYS,
  OPRF_SUITE,
  PROTOCOL_VERSION,
  publicKeyOf,
  toBase64,
  type DirectoryDocument,
} from "@vextr/service-client/wire";
import type { LookupConfig } from "../config";
import { readJsonObject } from "../http/body";
import type { Handler, Route } from "../http/router";
import { deriveIdentity, deriveKey, type OprfKeys } from "../keys";
import type { ServiceContext } from "../server";
import { LookupQuotas } from "../store/lookupQuotas";
import { UsedIds } from "../store/usedIds";
import { ATTESTATION_LIFETIME, AttestationVerifier, MAX_VERIFIED_AGE } from "./attestations";
import { Challenges } from "./challenges";
import { Evaluation, type Admission } from "./evaluation";

export interface LookupOptions {
  config: LookupConfig;
  context: ServiceContext;
  /** The only keys this server answers lookups with. */
  oprfKeys: OprfKeys;
  /** Domain to pubkey of the verifiers whose attestations allow lookups. */
  verifiers: ReadonlyMap<string, string>;
  admit?: Admission;
  /** What the document says about verifying identifiers. */
  offers: Pick<DirectoryDocument, "attests" | "identifiers" | "sms_countries">;
}

export interface Lookups {
  challenges: Challenges;
  attestations: AttestationVerifier;
  usedIds: UsedIds;
  /** By path. */
  routes: Map<string, Route>;
}

/** The part that verifiers and directories have in common: who they are, challenges and `/evaluate`. */
export function createLookups(options: LookupOptions): Lookups {
  const { config, context, oprfKeys, verifiers, admit = () => {} } = options;
  const { db, clock } = context;
  const usedIds = new UsedIds(db);
  const challenges = new Challenges(deriveKey(config.seed, "challenge-mac"), usedIds, clock);
  const attestations = new AttestationVerifier(verifiers, clock);
  const evaluation = new Evaluation({
    config,
    oprfKeys,
    challenges,
    attestations,
    quotas: new LookupQuotas(db, clock, config.lookupQuota, config.lookupsPerWeek),
    usedIds,
    holderKey: deriveKey(config.seed, "lookup-holder"),
    admit,
    db,
    clock,
  });

  const document = describe(options);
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
    ["/v1/evaluate", postJson("evaluate", (body) => evaluation.evaluate(body))],
  ]);
  return { challenges, attestations, usedIds, routes };
}

const post = (name: string, handler: Handler): Route => ({ name, methods: { POST: handler } });

export const postJson = (
  name: string,
  respond: (body: Record<string, unknown>, ip: string) => object | Promise<object>,
): Route =>
  post(name, async (request, ip) =>
    Response.json(await respond(await readJsonObject(request), ip)),
  );

const describe = ({ config, oprfKeys, verifiers, offers }: LookupOptions): DirectoryDocument => ({
  version: PROTOCOL_VERSION,
  domain: config.domain,
  pubkey: publicKeyOf(deriveIdentity(config.seed)),
  api: `https://${config.domain}/v1`,
  attests: offers.attests,
  accepts: Array.from(verifiers, ([domain, pubkey]) => ({ domain, pubkey })),
  identifiers: offers.identifiers,
  sms_countries: offers.sms_countries,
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
