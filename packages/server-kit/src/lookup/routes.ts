import {
  MAX_BATCH,
  OPRF_SUITE,
  PROTOCOL_VERSION,
  publicKeyOf,
  toBase64,
  type DirectoryDocument,
  type PassKeys,
} from "@vextr/service-client/wire";
import type { LookupConfig } from "../config";
import { parseJsonObject, readBody } from "../http/body";
import type { Handler, Route } from "../http/router";
import { deriveIdentity, deriveKey, type OprfKeys } from "../keys";
import type { ServiceContext } from "../server";
import { Identifiers } from "../store/identifiers";
import { LookupQuotas } from "../store/lookupQuotas";
import { UsedIds } from "../store/usedIds";
import { ATTESTATION_LIFETIME, AttestationVerifier, MAX_VERIFIED_AGE } from "./attestations";
import { Challenges } from "./challenges";
import { Evaluation, type Admission } from "./evaluation";
import { SignedRequests, type Signature } from "./signedRequests";

export interface LookupOptions {
  config: LookupConfig;
  context: ServiceContext;
  /** The only keys this server answers lookups with, at most one per scheme. */
  oprfKeys: OprfKeys;
  /** Domain to pubkey of the verifiers whose attestations allow lookups. */
  verifiers: ReadonlyMap<string, string>;
  admitNew?: Admission;
  /** What the document says about this kind of server. */
  offers: Pick<DirectoryDocument, "attests" | "identifiers" | "sms_countries" | "relays">;
  /** Only a verifier signs report passes. */
  passKeys?: () => PassKeys;
}

type Body = Record<string, unknown>;

export interface Lookups {
  attestations: AttestationVerifier;
  identifiers: Identifiers;
  usedIds: UsedIds;
  /** By path. */
  routes: Map<string, Route>;
  postSigned(
    name: string,
    respond: (body: Body, signature: Signature, ip: string) => object | Promise<object>,
  ): Route;
}

/** The part that verifiers and directories have in common: who they are, signed requests and `/evaluate`. */
export function createLookups(options: LookupOptions): Lookups {
  const { config, context, oprfKeys, verifiers, admitNew = () => {}, passKeys } = options;
  const { db, clock } = context;
  const usedIds = new UsedIds(db);
  const identifiers = new Identifiers(db, deriveKey(config.seed, "lookup-holder"));
  const challenges = new Challenges(deriveKey(config.seed, "challenge-mac"), usedIds, clock);
  const signedRequests = new SignedRequests(config.domain, challenges, clock);
  const attestations = new AttestationVerifier(verifiers, clock);
  const evaluation = new Evaluation({
    config,
    oprfKeys,
    attestations,
    identifiers,
    quotas: new LookupQuotas(db, clock, config.lookupQuota, config.lookupsPerWeek),
    usedIds,
    admitNew,
    db,
    clock,
  });

  const postSigned: Lookups["postSigned"] = (name, respond) =>
    post(name, async (request, ip) => {
      const bytes = await readBody(request);
      const signature = signedRequests.check(request, bytes);
      return Response.json(await respond(parseJsonObject(bytes), signature, ip));
    });

  const document = describe(options);
  const routes = new Map<string, Route>([
    [
      "/.well-known/featherbook.json",
      {
        name: "featherbook.json",
        methods: {
          GET: () =>
            Response.json(
              { ...document, pass_keys: passKeys?.() },
              { headers: { "Cache-Control": "max-age=300" } },
            ),
        },
      },
    ],
    ["/v1/challenge", post("challenge", () => Response.json(challenges.issue()))],
    ["/v1/evaluate", postSigned("evaluate", (body, by) => evaluation.evaluate(body, by))],
  ]);
  return { attestations, identifiers, usedIds, routes, postSigned };
}

const post = (name: string, handler: Handler): Route => ({ name, methods: { POST: handler } });

export const postJson = (name: string, respond: (body: Body) => object | Promise<object>): Route =>
  post(name, async (request) =>
    Response.json(await respond(parseJsonObject(await readBody(request)))),
  );

const describe = ({ config, oprfKeys, verifiers, offers }: LookupOptions): DirectoryDocument => ({
  version: PROTOCOL_VERSION,
  domain: config.domain,
  pubkey: publicKeyOf(deriveIdentity(config.seed)),
  api: `https://${config.domain}/v1`,
  accepts: Array.from(verifiers, ([domain, pubkey]) => ({ domain, pubkey })),
  oprf: {
    suite: OPRF_SUITE,
    mode: "voprf",
    keys: Object.fromEntries(
      Array.from(oprfKeys, ([name, pair]) => [name, toBase64(pair.publicKey)]),
    ),
  },
  lifetime: ATTESTATION_LIFETIME,
  max_verified_age: MAX_VERIFIED_AGE,
  max_batch: MAX_BATCH,
  ...offers,
});
