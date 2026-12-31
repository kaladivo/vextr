import { computed } from "@preact/signals-core";
import { DAY, foreignStatements, MAX_VERIFIED_AGE, parseAttestation, toNpub, unixNow, type Attestation, type Identifier } from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import type { FriendQuestion } from "@/model/people";
import { formatNumber } from "@/model/phoneNumbers";
import type { State } from "./state";
import { rowId } from "./storage/tables";

const SOON = 60 * DAY;
/** A question that I put off comes back. */
const PUT_OFF_FOR = 14 * DAY;
export const endsSoon = ({ expiresAt }: Attestation, now: number) => expiresAt < now + SOON;
/** The verifier renews nothing after this. */
export const isLast = ({ verifiedAt, expiresAt }: Attestation) => expiresAt >= verifiedAt + MAX_VERIFIED_AGE;

/** What I should confirm again, because somebody else did it too, or because it runs out or has ended. */
export function createChecks({ settings, identities, attestations, attesters, minute }: State) {
  const mine = computed(() => attestations.value.map(({ attestation }) => attestation));
  const foreign = computed(() => {
    const stored = settings.local.get("foreign") ?? [];
    return foreignStatements(mine.value, stored.flatMap((event) => parseAttestation(secp, event, attesters, minute.value) ?? []));
  });

  const all = computed((): readonly FriendQuestion[] =>
    identities.value.flatMap(({ identifier }): FriendQuestion[] => {
      const ask = (reason: "somebody else" | "runs out" | "ended", about: string): FriendQuestion[] => [
        { type: "confirm again", id: rowId("confirm again", about), reason, ...sourceOf(identifier) },
      ];
      const attestation = attestations.value.find((own) => own.identifier === identifier)?.attestation;
      if (!attestation) return ask("ended", identifier);
      const other = foreign.value.find(({ hash }) => hash === attestation.hash);
      if (other) return ask("somebody else", other.event.id);
      return isLast(attestation) && endsSoon(attestation, minute.value) ? ask("runs out", attestation.event.id) : [];
    }),
  );
  const isPutOff = (id: string) => (settings.local.get("postponed")?.[id] ?? 0) > minute.value - PUT_OFF_FOR;
  const questions = computed(() => all.value.filter(({ id }) => !isPutOff(id)));

  return {
    questions,
    /** `found` are the winners for my identifiers, as everyone sees them on the relays. */
    report(found: readonly Attestation[]) {
      settings.local.set("foreign", foreignStatements(mine.peek(), found).map(({ event }) => event));
    },
    postpone(questionId: string) {
      const isMine = all.peek().some(({ id }) => id === questionId);
      if (isMine) settings.local.set("postponed", { ...settings.local.get("postponed"), [questionId]: unixNow() });
    },
  };
}
export type Checks = ReturnType<typeof createChecks>;

const sourceOf = (identifier: Identifier) =>
  identifier.startsWith("tel:")
    ? ({ source: "phone", value: formatNumber(identifier.slice("tel:".length)) } as const)
    : ({ source: "nostr", value: toNpub(identifier.slice("nostr:".length)) } as const);
