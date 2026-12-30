import { batch, computed, effect, signal } from "@preact/signals-core";
import {
  bytesToHex,
  DAY,
  telIdentifier,
  unixNow,
  type Hex,
  type Identifier,
  type NostrEvent,
  type RelayRoles,
  type TelIdentifier,
} from "@vextr/core";
import {
  DirectoryClient,
  lookUpContacts,
  secretKeySigner,
  ServerError,
  type ContactLookup,
  type DirectoryDocument,
  type ErrorCode,
  type LookupSource,
  type Purpose,
  type Signer,
} from "@vextr/node/client";
import type { CodeProblem, Lookup, SendProblem, Verification } from "@/model/phone";
import { attests, type DirectoryConfig } from "./config";
import type { DiscoveryLoop } from "./discovery";
import { formatNumber } from "./phoneNumbers";
import { createLoop, remember } from "./reactive";
import type { State } from "./state";
import { rowId, type RowOf } from "./storage/tables";

const SEND_AGAIN = 60;
const RENEW_BEFORE = 60 * DAY;
/** Counts as a new problem when it repeats. */
type LookupProblem = { readonly type: "no answer" } | { readonly type: "limit"; readonly moreAt: number | null } | { readonly type: "verify again" };
export type ServerState = "connected" | "connecting" | "unreachable" | "error";

export const addressOf = ({ domain, baseUrl }: Pick<DirectoryConfig, "domain" | "baseUrl">) => baseUrl ?? `https://${domain}`;

/** Everything that directories do: confirm my numbers and look up the numbers of others. */
export function createDirectories(state: State, discovery: DiscoveryLoop) {
  const { tables, settings, keys, attestations, identities, wantedDirectories } = state;
  const clientOf = remember((config: DirectoryConfig) => new DirectoryClient({ ...config, oprfKeys: { ...config.oprfKeys } }));
  const states = signal<Readonly<Record<string, ServerState>>>({});

  const setState = (domain: string, next: ServerState) => {
    states.value = { ...states.peek(), [domain]: next };
  };
  const keyFor = (identifier: Identifier): Signer => secretKeySigner(keys.discovery(identifier).sk);

  /** Asks what each directory recommends today. */
  async function refresh(): Promise<boolean> {
    const answers = await Promise.all(
      wantedDirectories.peek().map(async (config) => {
        try {
          const document = await clientOf(config).info();
          setState(config.domain, "connected");
          return [[config.domain, rolesOf(document)] as const];
        } catch (error) {
          setState(config.domain, isNetworkProblem(error) ? "unreachable" : "error");
          return [];
        }
      }),
    );
    const found = Object.fromEntries(answers.flat());
    const before = settings.local.get("recommended") ?? {};
    if (JSON.stringify({ ...before, ...found }) !== JSON.stringify(before)) settings.local.set("recommended", { ...before, ...found });
    return answers.every((answer) => answer.length > 0);
  }

  // My number

  const step = signal<{ readonly sending: boolean; readonly checking: boolean; readonly problem: CodeProblem | null; readonly sendAgainAt: number | null }>({
    sending: false,
    checking: false,
    problem: null,
    sendAgainAt: null,
  });
  const setStep = (change: Partial<typeof step.value>) => {
    step.value = { ...step.peek(), ...change };
  };

  const verification = computed((): Verification => {
    const { sending, checking, problem, sendAgainAt } = step.value;
    const verified = settings.local.get("verified");
    const verifying = settings.local.get("verifying");
    if (verified) return { step: "verified", number: formatNumber(verified) };
    if (!verifying) return { step: "number", sending, problem: isSendProblem(problem) ? problem : null, sendAgainAt };
    return { step: "code", number: formatNumber(verifying.number), checking, sending, problem, sendAgainAt: verifying.sendAgainAt };
  });

  const attesterFor = (scheme: "tel" | "nostr") => wantedDirectories.value.find(({ oprfKeys }) => `${scheme}/discovery/1` in oprfKeys);

  async function sendCode(typed: string) {
    const identifier = telIdentifier(typed);
    const directory = attesterFor("tel");
    if (!identifier || !directory || step.peek().sending) return;
    settings.local.set("verified", null);
    setStep({ sending: true, problem: null });
    try {
      const { session, expires_at: expiresAt } = await clientOf(directory).verifyPhone(identifier, [keyFor(identifier)]);
      settings.local.set("verifying", { number: numberOf(identifier), session, expiresAt, sendAgainAt: unixNow() + SEND_AGAIN });
      setStep({ sending: false, sendAgainAt: null });
    } catch (error) {
      const wait = error instanceof ServerError ? error.retryAfter : undefined;
      const verifying = settings.local.get("verifying");
      if (verifying && wait) settings.local.set("verifying", { ...verifying, sendAgainAt: unixNow() + wait });
      setStep({ sending: false, problem: problemOf(error), sendAgainAt: wait ? unixNow() + wait : null });
    }
  }

  async function confirmCode(code: string) {
    const verifying = settings.local.get("verifying");
    const identifier = verifying && telIdentifier(verifying.number);
    const directory = attesterFor("tel");
    if (!verifying || !identifier || !directory || step.peek().checking) return;
    if (!verifying.session || verifying.expiresAt <= unixNow()) return setStep({ problem: "expired" });
    setStep({ checking: true, problem: null });
    try {
      const [attestation] = await clientOf(directory).confirm(verifying.session, code, [keyFor(identifier).pubkey]);
      if (!attestation) throw new Error("No attestation");
      batch(() => {
        const id = rowId(identifier);
        tables.identity.put(id, { identifier, attestation, removed: false });
        if (!settings.shared.get("mainPhone")) settings.shared.set("mainPhone", id);
        settings.local.set("verifying", null);
        settings.local.set("verified", numberOf(identifier));
        setStep({ checking: false });
      });
    } catch (error) {
      const problem = problemOf(error);
      if (problem === "too many tries" || problem === "expired") settings.local.set("verifying", { ...verifying, session: null });
      setStep({ checking: false, problem });
    }
  }

  /** A confirmation lasts a year, so it is renewed long before anyone loses me. */
  async function renew(): Promise<boolean> {
    const results = await Promise.all(
      attestations.value.map(async ({ identifier, attestation: { domain, expiresAt, event } }) => {
        const directory = state.directories.value.find((config) => config.domain === domain);
        if (!directory || expiresAt > unixNow() + RENEW_BEFORE) return true;
        const renewed = await clientOf(directory).renew(identifier, copyOf(event), keyFor(identifier)).catch(() => null);
        if (renewed) tables.identity.change(rowId(identifier), { attestation: renewed });
        return renewed !== null;
      }),
    );
    return results.every(Boolean);
  }

  // Numbers of others

  const problem = signal<LookupProblem | null>(null);
  const isAnswered = ({ outputs, hashes }: Pick<RowOf<"contact">, "outputs" | "hashes">, configs: readonly DirectoryConfig[]) =>
    configs.every((config) => outputs?.[config.domain] !== undefined && (!attests(config) || hashes?.[config.domain] !== undefined));

  const selected = computed(() => {
    const mine = new Set(identities.value.map(({ identifier }) => identifier));
    return [...tables.contact.rows().values()].filter(({ identifier, leftOut }) => identifier.startsWith("tel:") && !leftOut && !mine.has(identifier));
  });
  const unanswered = computed(() => selected.value.filter((contact) => !isAnswered(contact, wantedDirectories.value)));

  function sourcesFor(scheme: "tel" | "nostr", configs: readonly DirectoryConfig[], purposes: readonly Purpose[]): LookupSource[] | null {
    const mine = attestations.value.find(({ attestation }) => attestation.scheme === scheme) ?? (scheme === "nostr" ? attestations.value[0] : undefined);
    if (!mine) return null;
    return configs.flatMap((config) => {
      const possible = purposes.filter((purpose) => `${scheme}/${purpose}/1` in config.oprfKeys);
      const source = { directory: clientOf(config), purposes: possible, attestation: copyOf(mine.attestation.event), key: keyFor(mine.identifier) };
      return possible.length > 0 ? [source] : [];
    });
  }

  function storeAnswers(answers: readonly ContactLookup[]) {
    batch(() => {
      for (const { identifier, answers: all } of answers) {
        const id = rowId(identifier);
        const isMe = tables.identity.get(id) !== undefined;
        const table = isMe ? tables.identity : tables.contact;
        const secrets = all.flatMap(({ domain, circleSecret }) => (circleSecret ? [[domain, bytesToHex(circleSecret)] as const] : []));
        const outputs = { ...table.get(id)?.outputs, ...Object.fromEntries(secrets) };
        if (isMe) tables.identity.change(id, { outputs });
        const hashes = all.flatMap(({ domain, discoveryHash }) => (discoveryHash ? [[domain, discoveryHash] as const] : []));
        if (!isMe) tables.contact.change(id, { outputs, hashes: { ...tables.contact.get(id)?.hashes, ...Object.fromEntries(hashes) } });
      }
    });
  }

  /** What was answered stays, so after an error the rest goes on from there. */
  async function lookUp(identifiers: readonly Identifier[], scheme: "tel" | "nostr", configs: readonly DirectoryConfig[]) {
    const sources = sourcesFor(scheme, configs, ["circle", "discovery"]);
    if (!sources) throw new NotVerified();
    if (sources.length === 0) return;
    try {
      for await (const answers of lookUpContacts(sources, [...identifiers])) storeAnswers(answers);
    } catch (error) {
      const left = error instanceof ServerError && error.code === "quota_exceeded" ? (error.remaining ?? 0) : 0;
      // Only a whole batch was too much.
      if (left === 0 || left >= identifiers.length) throw error;
      for await (const answers of lookUpContacts(sources, identifiers.slice(0, left))) storeAnswers(answers);
      throw error;
    }
  }

  const lookingUp = createLoop(async () => {
    const configs = wantedDirectories.value;
    const isWanted = settings.local.get("isLookingUp") ?? false;
    const mine = identities.value.filter((row) => row.identifier.startsWith("tel:") && !configs.every(({ domain }) => row.outputs?.[domain]));
    const contacts = isWanted ? unanswered.value : [];
    if (attestations.value.length === 0) {
      if (isWanted) problem.value = { type: "verify again" };
      return true;
    }
    try {
      if (mine.length > 0) await lookUp(mine.map(({ identifier }) => identifier), "tel", configs);
      if (contacts.length > 0) {
        // Directories that already know all of them are not asked again.
        const missing = configs.filter((config) => contacts.some((contact) => !isAnswered(contact, [config])));
        await lookUp(contacts.map(({ identifier }) => identifier), "tel", missing);
      }
      problem.value = null;
      if (!isWanted) return true;
      if ((await discovery.look()) === null) return false;
      batch(() => {
        const next = settings.shared.get("nextDirectories");
        if (next && unanswered.value.length === 0) {
          settings.shared.set("directories", next);
          settings.shared.set("nextDirectories", null);
        }
        settings.local.set("isLookingUp", unanswered.value.length > 0);
      });
      return unanswered.value.length === 0;
    } catch (error) {
      problem.value = lookupProblemOf(error);
      if (problem.value.type === "no answer") void refresh();
      return problem.value.type === "verify again";
    }
  }, { delay: 200, retry: 5000 });

  const lookup = computed((): Lookup => {
    const [total, left] = [selected.value.length, unanswered.value.length];
    const done = total - left;
    const now = problem.value;
    if (settings.local.get("isLookingUp")) {
      if (now?.type === "verify again") return { state: "verify again" };
      if (now?.type === "limit") return { state: "limit reached", done, total, moreAt: now.moreAt };
      const directories = wantedDirectories.value.map(({ domain }) => ({
        name: domain,
        answers: states.value[domain] === undefined || states.value[domain] === "connected",
      }));
      return { state: now ? "waiting" : "running", done, total, directories };
    }
    if (done === 0) return { state: "none" };
    const looked = state.people.value.filter(({ connects }) => connects);
    return {
      state: "finished",
      onVextr: looked.filter(({ friend }) => friend !== null).map(({ id, name }) => ({ id, name })),
      connecting: looked.filter(({ friend }) => friend === null).length,
    };
  });

  function startLookup() {
    settings.local.set("isLookingUp", true);
    problem.value = null;
    lookingUp.wake();
  }

  /** The discovery hash of one revealed number. It costs one lookup. */
  async function hashOf(identifier: TelIdentifier): Promise<Hex | null> {
    const known = tables.contact.get(rowId(identifier))?.hashes ?? {};
    const [first] = Object.values(known);
    if (first) return first;
    const sources = sourcesFor("tel", state.directories.value.filter(attests), ["discovery"]);
    if (!sources) return null;
    for await (const [answer] of lookUpContacts(sources, [identifier])) return answer?.answers[0]?.discoveryHash ?? null;
    return null;
  }

  const refreshing = createLoop(async () => (await Promise.all([refresh(), renew()])).every(Boolean), { retry: 10_000 });

  return {
    states,
    clientOf,
    attesterFor,
    keyFor,
    refresh: refreshing.wake,
    verification,
    sendCode,
    confirmCode,
    forgetVerification() {
      batch(() => {
        settings.local.set("verifying", null);
        settings.local.set("verified", null);
        setStep({ sending: false, checking: false, problem: null, sendAgainAt: null });
      });
    },
    lookup,
    selected,
    startLookup,
    /** After a restore: goes on where another device stopped. */
    resumeLookup() {
      if (unanswered.peek().length > 0 && attestations.peek().length > 0) startLookup();
    },
    lookUp,
    hashOf,
    start: () =>
      effect(() => {
        const isMissing = identities.value.some(({ identifier, outputs }) => identifier.startsWith("tel:") && !outputs) && attestations.value.length > 0;
        if (isMissing || settings.local.get("isLookingUp")) lookingUp.wake();
      }),
    stop() {
      lookingUp.stop();
      refreshing.stop();
      problem.value = null;
      states.value = {};
    },
  };
}
export type Directories = ReturnType<typeof createDirectories>;

export class NotVerified extends Error {}

/** The client of the directories does not promise to leave an event as it is. */
const copyOf = (event: NostrEvent) => ({ ...event, tags: event.tags.map((tag) => [...tag]) });

const numberOf = (identifier: TelIdentifier) => identifier.slice("tel:".length);

const rolesOf = ({ relays }: DirectoryDocument): RelayRoles => ({ inbox: relays.discovery, market: relays.offers });

/** `fetch` throws a TypeError when there is no connection. */
export const isNetworkProblem = (error: unknown) => error instanceof TypeError || (error instanceof ServerError && error.status >= 500 && error.code === "unknown");

const PROBLEMS: Partial<Record<ErrorCode | "unknown", CodeProblem>> = {
  country_not_supported: "country not supported",
  sms_unavailable: "sms unavailable",
  sms_daily_limit: "daily limit",
  rate_limited: "too many requests",
  invalid_code: "wrong code",
  too_many_attempts: "too many tries",
  session_expired: "expired",
};

function problemOf(error: unknown): CodeProblem {
  if (isNetworkProblem(error)) return "offline";
  return (error instanceof ServerError && PROBLEMS[error.code]) || "failed";
}

const CODE_ONLY: readonly (CodeProblem | null)[] = [null, "wrong code", "too many tries", "expired"];
const isSendProblem = (problem: CodeProblem | null): problem is SendProblem => !CODE_ONLY.includes(problem);

function lookupProblemOf(error: unknown): LookupProblem {
  if (error instanceof NotVerified) return { type: "verify again" };
  if (!(error instanceof ServerError)) return { type: "no answer" };
  if (error.code === "quota_exceeded") return { type: "limit", moreAt: error.retryAfter ? unixNow() + error.retryAfter : null };
  return error.code === "invalid_attestation" ? { type: "verify again" } : { type: "no answer" };
}

