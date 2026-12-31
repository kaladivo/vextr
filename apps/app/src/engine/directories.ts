import { batch, computed, effect, signal } from "@preact/signals-core";
import {
  bytesToHex,
  DAY,
  MINUTE,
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
} from "@vextr/service-client";
import type { CodeProblem, Lookup, SendProblem, Verification } from "@/model/phone";
import type { DirectoryConfig } from "./config";
import type { DiscoveryLoop } from "./discovery";
import { formatNumber } from "./phoneNumbers";
import { createLoop, remember } from "./reactive";
import type { State } from "./state";
import { rowId, type RowOf } from "./storage/tables";

const SEND_AGAIN = 60;
const RENEW_BEFORE = 60 * DAY;
/** What a directory answers at most at once. */
const BATCH = 100;
/** Relays and the apps of others refuse messages from the future. */
const MAX_CLOCK_ERROR = 10 * MINUTE;
type LookupProblem = { readonly type: "no answer" } | { readonly type: "limit"; readonly isMine: boolean; readonly moreAt: number | null } | { readonly type: "verify again" };
export type ServerState = "connected" | "connecting" | "unreachable" | "error";

export const addressOf = ({ domain, baseUrl }: Pick<DirectoryConfig, "domain" | "baseUrl">) => baseUrl ?? `https://${domain}`;

/** What one server is asked about somebody. */
type Question = { readonly config: DirectoryConfig; readonly purpose: Purpose };

/** My number at the verifier, and the numbers of others at the verifier and the directories. */
export function createDirectories(state: State, discovery: DiscoveryLoop) {
  const { tables, settings, keys, attestations, identities, wantedDirectories } = state;
  const { verifier } = state.config;
  const clientOf = remember((config: DirectoryConfig) => new DirectoryClient({ ...config, oprfKeys: { ...config.oprfKeys } }));
  const states = signal<Readonly<Record<string, ServerState>>>({});

  const setState = (domain: string, next: ServerState) => {
    states.value = { ...states.peek(), [domain]: next };
  };
  const keyFor = (identifier: Identifier): Signer => secretKeySigner(keys.discovery(identifier).sk);

  /** Asks what each server recommends today. */
  async function refresh(): Promise<boolean> {
    const answers = await Promise.all(
      [verifier, ...wantedDirectories.peek()].map(async (config) => {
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

  const isClockWrong = signal(false);
  async function checkClock(): Promise<boolean> {
    const time = await clientOf(verifier).time();
    isClockWrong.value = Math.abs(time - unixNow()) > MAX_CLOCK_ERROR;
    return true;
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

  async function sendCode(typed: string) {
    const identifier = telIdentifier(typed);
    if (!identifier || step.peek().sending) return;
    settings.local.set("verified", null);
    setStep({ sending: true, problem: null });
    try {
      const { session } = await clientOf(verifier).verifyPhone(identifier, [keyFor(identifier)]);
      settings.local.set("verifying", { number: numberOf(identifier), session, sendAgainAt: unixNow() + SEND_AGAIN });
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
    if (!verifying || !identifier || step.peek().checking) return;
    if (!verifying.session) return setStep({ problem: "expired" });
    setStep({ checking: true, problem: null });
    try {
      const [attestation] = await clientOf(verifier).confirm(verifying.session, code, [keyFor(identifier).pubkey]);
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
      attestations.value.map(async ({ identifier, attestation: { expiresAt, event } }) => {
        if (expiresAt > unixNow() + RENEW_BEFORE) return true;
        const renewed = await clientOf(verifier).renew(identifier, copyOf(event), keyFor(identifier)).catch(() => null);
        if (renewed) tables.identity.change(rowId(identifier), { attestation: renewed });
        return renewed !== null;
      }),
    );
    return results.every(Boolean);
  }

  // Numbers of others

  const problem = signal<LookupProblem | null>(null);
  type Answers = Pick<RowOf<"contact">, "outputs" | "hashes">;
  /** What is still unknown about at least one of them. */
  const circleQuestions = (rows: readonly Pick<Answers, "outputs">[]): readonly Question[] =>
    wantedDirectories.value
      .filter(({ domain }) => rows.some(({ outputs }) => outputs?.[domain] === undefined))
      .map((config) => ({ config, purpose: "circle" }));
  const questionsAbout = (rows: readonly Answers[]): readonly Question[] => [
    ...circleQuestions(rows),
    // Last, because a directory can refuse a new number, and then nobody has charged for it yet.
    ...(rows.some(({ hashes }) => hashes?.[verifier.domain] === undefined) ? [{ config: verifier, purpose: "discovery" } as const] : []),
  ];

  const selected = computed(() => {
    const mine = new Set(identities.value.map(({ identifier }) => identifier));
    return [...tables.contact.rows().values()].filter(({ identifier, leftOut }) => identifier.startsWith("tel:") && !leftOut && !mine.has(identifier));
  });
  const unanswered = computed(() => selected.value.filter((contact) => questionsAbout([contact]).length > 0));
  const wanted = computed(() => {
    if (settings.local.get("isLookingUp")) return unanswered.value;
    const added = settings.local.get("added") ?? [];
    return unanswered.value.filter(({ identifier }) => added.includes(identifier));
  });

  function sourcesFor(scheme: "tel" | "nostr", questions: readonly Question[]): LookupSource[] | null {
    const mine = attestations.value.find(({ attestation }) => attestation.scheme === scheme) ?? (scheme === "nostr" ? attestations.value[0] : undefined);
    if (!mine) return null;
    return questions.map(({ config, purpose }) => ({
      directory: clientOf(config),
      purposes: [purpose],
      attestation: copyOf(mine.attestation.event),
      key: keyFor(mine.identifier),
    }));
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

  /** By what was asked. Looping over the same lookup again pays nothing twice. */
  const unfinished = new Map<string, AsyncIterable<ContactLookup[]>>();

  async function lookUpBatch(identifiers: readonly Identifier[], scheme: "tel" | "nostr", questions: readonly Question[]) {
    const sources = sourcesFor(scheme, questions);
    if (!sources) throw new NotVerified();
    const key = JSON.stringify([identifiers, sources.map(({ directory, attestation }) => [directory.domain, attestation.id])]);
    const lookup = unfinished.get(key) ?? lookUpContacts(sources, [...identifiers]);
    unfinished.set(key, lookup);
    for await (const answers of lookup) storeAnswers(answers);
    unfinished.delete(key);
  }

  /** What was answered stays, so after an error the rest goes on from there. */
  async function lookUp(identifiers: readonly Identifier[], scheme: "tel" | "nostr", questions: readonly Question[]) {
    if (questions.length === 0) return;
    for (let start = 0; start < identifiers.length; start += BATCH) {
      const some = identifiers.slice(start, start + BATCH);
      try {
        await lookUpBatch(some, scheme, questions);
      } catch (error) {
        const left = error instanceof ServerError && error.code === "quota_exceeded" ? (error.remaining ?? 0) : 0;
        // Only a whole batch was too much.
        if (left > 0 && left < some.length) await lookUpBatch(some.slice(0, left), scheme, questions);
        throw error;
      }
    }
  }

  /** Each server is asked only about those it has not answered yet, so it learns nothing about the others. */
  async function lookUpMissing<Row extends { readonly identifier: Identifier }>(rows: readonly Row[], missingIn: (rows: readonly Row[]) => readonly Question[]) {
    const alike = new Map<string, Row[]>();
    for (const row of rows) {
      const key = missingIn([row]).map(({ config }) => config.domain).join();
      alike.set(key, alike.get(key) ?? []);
      alike.get(key)?.push(row);
    }
    for (const some of alike.values()) await lookUp(some.map(({ identifier }) => identifier), "tel", missingIn(some));
  }

  const isLimited = () => problem.value?.type === "limit" && problem.value.moreAt !== null && problem.value.moreAt > unixNow();

  const lookingUp = createLoop(async () => {
    if (isLimited()) return false;
    const isWanted = settings.local.get("isLookingUp") || settings.local.get("added") !== null;
    const mine = identities.value.filter(({ identifier }) => identifier.startsWith("tel:"));
    if (attestations.value.length === 0) {
      if (isWanted) problem.value = { type: "verify again" };
      return true;
    }
    try {
      await lookUpMissing(mine, circleQuestions);
      await lookUpMissing(wanted.value, questionsAbout);
      problem.value = null;
      if (!isWanted) return true;
      if ((await discovery.look()) === null) return false;
      batch(() => {
        const next = settings.shared.get("nextDirectories");
        if (next && unanswered.value.length === 0) {
          settings.shared.set("directories", next);
          settings.shared.set("nextDirectories", null);
        }
        if (wanted.value.length > 0) return;
        if (settings.local.get("isLookingUp")) settings.shared.set("wantsLookup", null);
        settings.local.set("isLookingUp", null);
        settings.local.set("added", null);
      });
      return wanted.value.length === 0;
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
      if (now?.type === "limit") return { state: "limit reached", done, total, isMine: now.isMine, moreAt: now.moreAt };
      const servers = [...wantedDirectories.value, verifier].map(({ domain }) => ({
        name: domain,
        answers: states.value[domain] === undefined || states.value[domain] === "connected",
      }));
      return { state: now ? "waiting" : "running", done, total, servers };
    }
    if (done === 0) return { state: "none" };
    const looked = state.people.value.filter(({ connects }) => connects);
    return {
      state: "finished",
      onVextr: looked.filter(({ friend }) => friend !== null).map(({ id, name }) => ({ id, name })),
      connecting: looked.filter(({ friend }) => friend === null).length,
    };
  });

  /** The whole address book. */
  function startLookup() {
    settings.shared.set("wantsLookup", true);
    settings.local.set("isLookingUp", true);
    problem.value = null;
    lookingUp.wake();
  }

  function lookUpAdded(identifiers: readonly Identifier[]) {
    if (identifiers.length === 0) return;
    settings.local.set("added", [...new Set([...(settings.local.get("added") ?? []), ...identifiers])]);
    lookingUp.wake();
  }

  /** The discovery hash of one revealed number. It costs one lookup. */
  async function hashOf(identifier: TelIdentifier): Promise<Hex | null> {
    const known = tables.contact.get(rowId(identifier))?.hashes?.[verifier.domain];
    if (known) return known;
    const sources = sourcesFor("tel", [{ config: verifier, purpose: "discovery" }]);
    if (!sources) return null;
    for await (const [answer] of lookUpContacts(sources, [identifier])) return answer?.answers[0]?.discoveryHash ?? null;
    return null;
  }

  const refreshing = createLoop(async () => (await Promise.all([refresh(), checkClock(), renew()])).every(Boolean), { retry: 10_000 });

  return {
    states,
    /** This device is minutes away from the time of the verifier. */
    isClockWrong,
    clientOf,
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
    lookUpAdded,
    /** After a restore: goes on where another device stopped. */
    resumeLookup() {
      if (settings.shared.get("wantsLookup") && attestations.peek().length > 0) startLookup();
    },
    lookUpNostr: (identifiers: readonly Identifier[]) => lookUp(identifiers, "nostr", [{ config: verifier, purpose: "discovery" }]),
    hashOf,
    start: () =>
      effect(() => {
        const isMissing = identities.value.some(({ identifier, outputs }) => identifier.startsWith("tel:") && !outputs) && attestations.value.length > 0;
        if (isMissing || settings.local.get("isLookingUp") || settings.local.get("added")) lookingUp.wake();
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

/** `fetch` throws a TypeError when there is no connection, and a TimeoutError when the server stays silent. */
export const isNetworkProblem = (error: unknown) =>
  error instanceof TypeError || (error instanceof Error && error.name === "TimeoutError") || (error instanceof ServerError && error.status >= 500 && error.code === "unknown");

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
  if (error.code === "quota_exceeded" || error.code === "verifier_daily_limit")
    return { type: "limit", isMine: error.code === "quota_exceeded", moreAt: error.retryAfter ? unixNow() + error.retryAfter : null };
  return error.code === "invalid_attestation" ? { type: "verify again" } : { type: "no answer" };
}

