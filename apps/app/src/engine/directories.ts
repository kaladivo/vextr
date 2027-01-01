import { batch, computed, effect, signal } from "@preact/signals-core";
import {
  bytesToHex,
  compareAttestations,
  DAY,
  MINUTE,
  parseAttestation,
  randomBelow,
  unixNow,
  type Hex,
  type Identifier,
  type NostrEvent,
  type TelIdentifier,
} from "@vextr/core";
import {
  DirectoryClient,
  lookUpContacts,
  secretKeySigner,
  ServerError,
  type ContactLookup,
  type ErrorCode,
  type LookupSource,
  type PassKeys,
  type Signer,
} from "@vextr/service-client";
import { ristretto, secp } from "@vextr/native-crypto";
import type { CodeProblem, Lookup, SendProblem, Verification } from "@/model/phone";
import { formatNumber } from "@/model/phoneNumbers";
import { endsSoon, isLast } from "./checks";
import type { DirectoryConfig } from "./config";
import type { DiscoveryLoop } from "./discovery";
import { telIdentifier } from "./phoneNumbers";
import { createLoop, remember } from "./reactive";
import type { State } from "./state";
import { rowId, type RowOf } from "./storage/tables";

const SEND_AGAIN = 60;
/** At most, between two renewals. */
const RENEWAL_PAUSE = 5 * DAY;
/** Small enough that a slow phone soon shows how far it got. A server takes 60 questions a minute. */
const BATCH = 25;
/** Relays and the apps of others refuse messages from the future. */
const MAX_CLOCK_ERROR = 10 * MINUTE;
type LookupProblem = { readonly type: "no answer" } | { readonly type: "limit"; readonly isMine: boolean; readonly moreAt: number | null } | { readonly type: "verify again" };
export type ServerState = "connected" | "connecting" | "unreachable" | "error";

export const addressOf = ({ domain, baseUrl }: Pick<DirectoryConfig, "domain" | "baseUrl">) => baseUrl ?? `https://${domain}`;

/** Names the hashes of a verifier. They depend on its domain, so after it moved everyone has to be looked up again. */
export const hashNameOf = ({ domain, pubkey }: DirectoryConfig) => `${domain} ${pubkey}`;

/** My number at the verifier, and the numbers of others at the verifier and the directories. */
export function createDirectories(state: State, discovery: DiscoveryLoop) {
  const { tables, settings, keys, attestations, attesters, identities, wantedDirectories } = state;
  const { verifier } = state.config;
  const clientOf = remember((config: DirectoryConfig) => new DirectoryClient({ ...config, oprfKeys: { ...config.oprfKeys } }));
  const states = signal<Readonly<Record<string, ServerState>>>({});

  const setState = (domain: string, next: ServerState) => {
    states.value = { ...states.peek(), [domain]: next };
  };
  const keyFor = (identifier: Identifier): Signer => secretKeySigner(keys.discovery(identifier).sk);

  /** Whether each server answers with its pinned keys. */
  async function refresh(): Promise<boolean> {
    const answers = await Promise.all(
      [verifier, ...wantedDirectories.peek()].map(async (config) => {
        try {
          const { pass_keys: passKeys } = await clientOf(config).info();
          if (config === verifier && passKeys) storePassKeys(passKeys);
          setState(config.domain, "connected");
          return true;
        } catch (error) {
          setState(config.domain, isNetworkProblem(error) ? "unreachable" : "error");
          return false;
        }
      }),
    );
    return answers.every(Boolean);
  }

  /** The first key of a month stays. With a second one the verifier could find out which reports are mine. */
  function storePassKeys(passKeys: PassKeys) {
    const known = settings.local.get("passKeys");
    settings.local.set("passKeys", Object.fromEntries(Object.entries(passKeys).map(([month, key]) => [month, known?.[month] ?? key])));
  }

  const clockError = signal<number | null>(null);
  const isClockWrong = computed(() => Math.abs(clockError.value ?? 0) > MAX_CLOCK_ERROR);
  async function checkClock(): Promise<boolean> {
    const time = await clientOf(verifier).time();
    clockError.value = time - unixNow();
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
    if (change.problem === "wrong clock") refreshing.wake();
  };

  const verification = computed((): Verification => {
    const { sending, checking, problem, sendAgainAt } = step.value;
    const confirmed = settings.local.get("verified");
    const verified = attestations.value.some(({ identifier }) => identifier === `tel:${confirmed}`) ? confirmed : null;
    const verifying = settings.local.get("verifying");
    if (verified) return { step: "verified", number: formatNumber(verified) };
    if (!verifying) return { step: "number", sending, problem: isSendProblem(problem) ? problem : null, sendAgainAt };
    return { step: "code", number: formatNumber(verifying.number), checking, sending, problem, sendAgainAt: verifying.sendAgainAt };
  });

  async function sendCode(number: string) {
    if (step.peek().sending) return;
    const identifier = telIdentifier(number);
    settings.local.set("verified", null);
    setStep({ sending: true, problem: null });
    try {
      const { session } = await clientOf(verifier).verifyPhone(identifier, keyFor(identifier));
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
    if (!verifying || step.peek().checking) return;
    const identifier = telIdentifier(verifying.number);
    if (!verifying.session) return setStep({ problem: "expired" });
    setStep({ checking: true, problem: null });
    try {
      const attestation = await clientOf(verifier).confirm(verifying.session, code, keyFor(identifier).pubkey);
      batch(() => {
        storeAttestation(identifier, attestation);
        if (!settings.shared.get("mainPhone")) settings.shared.set("mainPhone", rowId(identifier));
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

  /** The servers refuse all but the newest one, so an answer that comes late must not replace it. */
  function storeAttestation(identifier: Identifier, event: NostrEvent) {
    const id = rowId(identifier);
    const read = (value: NostrEvent | null | undefined) => value && parseAttestation(secp, value, attesters, unixNow());
    const [before, next] = [read(tables.identity.get(id)?.attestation), read(event)];
    if (before && next && compareAttestations(before, next) < 0) return;
    tables.identity.put(id, { identifier, attestation: event, removed: false });
  }

  /**
   * A confirmation lasts a year and is renewed long before that. One at a time with days in between, so that the verifier
   * cannot tell which of them belong to one person.
   */
  async function renew(): Promise<boolean> {
    const now = unixNow();
    const due = attestations.peek().filter(({ attestation }) => endsSoon(attestation, now) && !isLast(attestation));
    const next = due[randomBelow(Math.max(1, due.length))];
    if (!next || (settings.local.get("renewAfter") ?? 0) > now) return true;
    const { identifier, attestation } = next;
    try {
      const renewed = await clientOf(verifier).renew(identifier, copyOf(attestation.event), keyFor(identifier));
      // It may have been removed in the meantime.
      if (!tables.identity.get(rowId(identifier))?.removed) storeAttestation(identifier, renewed);
    } catch (error) {
      if (isNetworkProblem(error)) return false;
    }
    settings.local.set("renewAfter", unixNow() + DAY + randomBelow(RENEWAL_PAUSE));
    return true;
  }

  // Numbers of others

  const problem = signal<LookupProblem | null>(null);
  const hashName = hashNameOf(verifier);
  type Answers = Pick<RowOf<"contact">, "outputs" | "hashes">;
  /** Who still has to answer about at least one of them. */
  const circleQuestions = (rows: readonly Pick<Answers, "outputs">[]): readonly DirectoryConfig[] =>
    wantedDirectories.value.filter(({ pubkey }) => rows.some(({ outputs }) => outputs?.[pubkey] === undefined));
  const questionsAbout = (rows: readonly Answers[]): readonly DirectoryConfig[] => [
    ...circleQuestions(rows),
    // Last, because a directory can refuse a new number, and then nobody has charged for it yet.
    ...(rows.some(({ hashes }) => hashes?.[hashName] === undefined) ? [verifier] : []),
  ];

  const selected = computed(() => {
    const mine = new Set(identities.value.map(({ identifier }) => identifier));
    return [...tables.contact.rows().values()].filter(({ identifier, leftOut }) => identifier.startsWith("tel:") && !leftOut && !mine.has(identifier));
  });
  const unanswered = computed(() => selected.value.filter((contact) => questionsAbout([contact]).length > 0));
  const wanted = computed(() => {
    if (settings.local.get("isLookingUp")) return unanswered.value;
    const added = settings.local.get("added") ?? [];
    return unanswered.value.filter(({ identifier, hashes }) => added.includes(identifier) || isOutdated(hashes));
  });
  const isOutdated = (hashes: RowOf<"contact">["hashes"]) => hashes !== null && hashes[hashName] === undefined;
  const outdatedFollows = computed(() =>
    [...tables.contact.rows().values()].flatMap(({ identifier, hashes }) => (identifier.startsWith("nostr:") && !tables.identity.get(rowId(identifier)) && isOutdated(hashes) ? [identifier] : [])),
  );

  function sourcesFor(scheme: "tel" | "nostr", questions: readonly DirectoryConfig[]): LookupSource[] | null {
    const mine = attestations.value.find(({ attestation }) => attestation.scheme === scheme) ?? (scheme === "nostr" ? attestations.value[0] : undefined);
    if (!mine) return null;
    return questions.map((config) => ({
      directory: clientOf(config),
      attestation: copyOf(mine.attestation.event),
      key: keyFor(mine.identifier),
    }));
  }

  /** Answers come in the order of the questions. */
  function storeAnswers(answers: readonly ContactLookup[], questions: readonly DirectoryConfig[]) {
    const byServer = (values: readonly (string | undefined)[], nameOf: (server: DirectoryConfig) => string) =>
      Object.fromEntries(questions.flatMap((server, i) => (values[i] === undefined ? [] : [[nameOf(server), values[i]]])));
    batch(() => {
      for (const { identifier, answers: all } of answers) {
        const id = rowId(identifier);
        const isMe = tables.identity.get(id) !== undefined;
        const table = isMe ? tables.identity : tables.contact;
        const outputs = { ...table.get(id)?.outputs, ...byServer(all.map(({ circleSecret }) => circleSecret && bytesToHex(circleSecret)), ({ pubkey }) => pubkey) };
        if (isMe) tables.identity.change(id, { outputs });
        const hashes = { ...tables.contact.get(id)?.hashes, ...byServer(all.map(({ discoveryHash }) => discoveryHash), hashNameOf) };
        if (!isMe) tables.contact.change(id, { outputs, hashes });
      }
    });
  }

  /** By what was asked. Looping over the same lookup again pays nothing twice. */
  const unfinished = new Map<string, AsyncIterable<ContactLookup[]>>();

  async function lookUpBatch(identifiers: readonly Identifier[], scheme: "tel" | "nostr", questions: readonly DirectoryConfig[]) {
    const sources = sourcesFor(scheme, questions);
    if (!sources) throw new NotVerified();
    const key = JSON.stringify([identifiers, sources.map(({ directory, attestation }) => [directory.domain, attestation.id])]);
    const lookup = unfinished.get(key) ?? lookUpContacts(sources, [...identifiers], { ristretto });
    unfinished.set(key, lookup);
    for await (const answers of lookup) storeAnswers(answers, questions);
    unfinished.delete(key);
  }

  /** What was answered stays, so after an error the rest goes on from there. */
  async function lookUp(identifiers: readonly Identifier[], scheme: "tel" | "nostr", questions: readonly DirectoryConfig[]) {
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
  async function lookUpMissing<Row extends { readonly identifier: Identifier }>(rows: readonly Row[], missingIn: (rows: readonly Row[]) => readonly DirectoryConfig[]) {
    const alike = new Map<string, Row[]>();
    for (const row of rows) {
      const key = missingIn([row]).map(({ domain }) => domain).join();
      alike.set(key, alike.get(key) ?? []);
      alike.get(key)?.push(row);
    }
    for (const some of alike.values()) await lookUp(some.map(({ identifier }) => identifier), "tel", missingIn(some));
  }

  const isLimited = () => problem.value?.type === "limit" && problem.value.moreAt !== null && problem.value.moreAt > unixNow();

  const lookingUp = createLoop(async () => {
    if (isLimited()) return false;
    const isWanted = settings.local.get("isLookingUp") || settings.local.get("added") !== null || wanted.value.length > 0;
    const mine = identities.value.filter(({ identifier }) => identifier.startsWith("tel:"));
    if (attestations.value.length === 0) {
      if (isWanted) problem.value = { type: "verify again" };
      return true;
    }
    try {
      if (outdatedFollows.value.length > 0) {
        await lookUp(outdatedFollows.value, "nostr", [verifier]);
        discovery.lookSoon();
      }
      await lookUpMissing(mine, circleQuestions);
      await lookUpMissing(wanted.value, questionsAbout);
      problem.value = null;
      if (!isWanted) return true;
      if (!(await discovery.look())) return false;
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
      connecting: looked.length,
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
    const known = tables.contact.get(rowId(identifier))?.hashes?.[hashName];
    if (known) return known;
    const sources = sourcesFor("tel", [verifier]);
    if (!sources) return null;
    for await (const [answer] of lookUpContacts(sources, [identifier], { ristretto })) return answer?.answers[0]?.discoveryHash ?? null;
    return null;
  }

  const refreshing = createLoop(async () => (await Promise.all([refresh(), checkClock()])).every(Boolean), { retry: 10_000 });
  const renewing = createLoop(renew, { retry: 10_000 });

  return {
    states,
    /** Seconds that this device is behind the verifier. Null before it answered. */
    clockError,
    /** This device is minutes away from the time of the verifier. */
    isClockWrong,
    isClockRight: computed(() => clockError.value !== null && !isClockWrong.value),
    clientOf,
    keyFor,
    refresh: refreshing.wake,
    renew: renewing.wake,
    storeAttestation,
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
    lookUpNostr: (identifiers: readonly Identifier[]) => lookUp(identifiers, "nostr", [verifier]),
    hashOf,
    start: () =>
      effect(() => {
        const isMissing = identities.value.some(({ identifier, outputs }) => identifier.startsWith("tel:") && !outputs) || wanted.value.length > 0 || outdatedFollows.value.length > 0;
        if ((isMissing && attestations.value.length > 0) || settings.local.get("isLookingUp") || settings.local.get("added")) lookingUp.wake();
      }),
    stop() {
      lookingUp.stop();
      refreshing.stop();
      renewing.stop();
      problem.value = null;
      states.value = {};
    },
  };
}
export type Directories = ReturnType<typeof createDirectories>;

export class NotVerified extends Error {}

/** The client of the directories does not promise to leave an event as it is. */
export const copyOf = (event: NostrEvent) => ({ ...event, tags: event.tags.map((tag) => [...tag]) });

const numberOf = (identifier: TelIdentifier) => identifier.slice("tel:".length);

/**
 * `fetch` throws a TypeError when there is no connection, and one of the others when the server stays silent. On phones
 * Expo throws an error of its own for all of that, which only its text tells apart.
 */
export function isNetworkProblem(error: unknown): boolean {
  if (error instanceof ServerError) return error.status >= 500 && error.code === "unknown";
  if (error instanceof TypeError) return true;
  return error instanceof Error && (["TimeoutError", "AbortError"].includes(error.name) || error.message.startsWith("fetch failed: "));
}

const PROBLEMS: Partial<Record<ErrorCode | "unknown", CodeProblem>> = {
  country_not_supported: "country not supported",
  invalid_identifier: "invalid number",
  sms_unavailable: "sms unavailable",
  sms_daily_limit: "daily limit",
  rate_limited: "too many requests",
  too_many_codes: "too many codes",
  wrong_clock: "wrong clock",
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

