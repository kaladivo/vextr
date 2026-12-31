import { computed, effect } from "@preact/signals-core";
import { DAY, HOUR, MINUTE, randomBelow, REPORTS_TO_HIDE, reportWrap, requestPass, unixNow, type Hex, type Month, type ReportReason } from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import { ServerError } from "@vextr/service-client";
import { sorted } from "@/model/list";
import type { ReportReach } from "@/model/market";
import type { Device } from "./device/device";
import { copyOf, type Directories } from "./directories";
import type { Intake } from "./intake";
import { isFromFriend, type OffersState } from "./offersState";
import { createLoop, groups } from "./reactive";
import { takenByOne, type Relays } from "./relays";
import type { State } from "./state";
import { rowId, type RowOf } from "./storage/tables";

/** Of one person in one month, so that nobody can empty a market. */
const MAX_COUNTED = 10;
const GIVE_UP_AFTER = 7 * DAY;

/** Long enough to undo it, and by chance, so that the author cannot match it with a chat that just ended. */
const waitingTime = () => 10 * MINUTE + randomBelow(HOUR - 10 * MINUTE);

/** Tells the other readers of an offer, without a name, that it breaks the rules, and counts what they tell me. */
export function createReports(state: State, offers: OffersState, intake: Intake, relays: Relays, directories: Directories, device: Device) {
  const { config, tables, settings, attestations, minute } = state;

  // Theirs

  const counted = groups(
    () => {
      const all = [...tables._version.rows().values()].flatMap(({ offer, reports }) => (reports ?? []).map((report) => ({ ...report, offer })));
      const counts = new Map<Hex, number>();
      return sorted(all, (a, b) => a.at - b.at).filter(({ key }) => {
        const count = (counts.get(key) ?? 0) + 1;
        counts.set(key, count);
        return count <= MAX_COUNTED;
      });
    },
    ({ offer, month }) => `${offer} ${month}`,
  );
  /** Offers that enough people reported in one month, with the reason that most of them gave. */
  const reported = computed(
    () =>
      new Map(
        [...counted.value.values()].flatMap((reports) => {
          const countOf = (reason: ReportReason) => reports.filter((report) => report.reason === reason).length;
          const [first] = sorted(reports, (a, b) => countOf(b.reason) - countOf(a.reason));
          return first && reports.length >= REPORTS_TO_HIDE ? [[first.offer, { count: reports.length, reason: first.reason }] as const] : [];
        }),
      ),
  );

  // My pass

  const month = computed((): Month => new Date(minute.value * 1000).toISOString().slice(0, 7));
  const phone = computed(() => attestations.value.find(({ attestation }) => attestation.scheme === "tel") ?? null);
  const pass = computed(() => {
    const last = settings.local.get("pass");
    return last?.month === month.value ? last : null;
  });

  /** Every app with a number asks once a month, so asking does not show who reports. */
  async function askForPass(): Promise<boolean> {
    const passKeys = settings.local.get("passKeys");
    if (!passKeys || !phone.value || pass.value) return true;
    if (!device.isActive()) return false;
    const now = month.value;
    const modulus = passKeys[now];
    if (!modulus) {
      directories.refresh();
      return false;
    }
    const { identifier, attestation } = phone.value;
    const { blinded, finish } = requestPass(secp, state.requiredRoot(), identifier, now, modulus);
    try {
      const signed = await directories.clientOf(config.verifier).signPass(now, blinded, copyOf(attestation.event), directories.keyFor(identifier));
      const next = finish(signed);
      if (next) settings.local.set("pass", next);
      return next !== null;
    } catch (error) {
      const isUsed = error instanceof ServerError && error.code === "quota_exceeded";
      if (isUsed) settings.local.set("pass", { month: now, signature: null });
      return isUsed;
    }
  }
  const asking = createLoop(
    () => {
      // Reports of others may have waited for the key of their month.
      intake.flush();
      return askForPass();
    },
    { retry: 30_000 },
  );

  // Mine

  const due = computed(() => {
    void minute.value;
    return [...tables._report.rows().values()].filter(({ at }) => at <= unixNow());
  });
  /** Not after I took it back, on any of my devices. */
  const isStillReported = (offer: Hex) => tables.mark.get(rowId(offer))?.reported ?? false;

  /** Only while somebody uses the app, so a push never shows that this phone has something to report. */
  const sending = createLoop(async () => {
    const now = unixNow();
    for (const { id, offer, at } of tables._report.rows().values()) if (at < now - GIVE_UP_AFTER || !isStillReported(offer)) tables._report.remove(id);
    const signature = pass.value?.signature;
    if (!device.isActive() || !relays.pool() || !signature) return true;
    const mine = { month: month.value, signature };
    const taken = await Promise.all(due.value.map((report) => send(report, mine)));
    return taken.every(Boolean);
  }, { retry: 30_000 });

  async function send({ id, offer, reason }: RowOf<"_report">, mine: { readonly month: Month; readonly signature: string }): Promise<boolean> {
    // Some time of the last day, because every reader can see it.
    const at = unixNow() - randomBelow(DAY);
    const isWanted = () => device.isActive() && isStillReported(offer);
    const taken = await Promise.all(
      bodiesToTell(offer).map(({ key, relays: urls }) =>
        takenByOne(relays.publish(urls, () => reportWrap(secp, state.requiredRoot(), { offer, reason, at, pass: mine }, key.pk, unixNow()), { lane: "market", isWanted })),
      ),
    );
    const isTold = taken.every(Boolean);
    if (isTold) tables._report.remove(id);
    return isTold;
  }

  const comesFromFriend = (offer: Hex) => {
    const received = offers.received.value.get(offer);
    return received !== undefined && isFromFriend(received);
  };
  /** A friend who wrote an offer could guess that it was me. */
  const bodiesToTell = (offer: Hex) => (comesFromFriend(offer) ? [] : offers.bodies.value.filter((body) => body.offer === offer));

  return {
    reported,
    report(offer: Hex, reason: ReportReason) {
      tables._report.put(rowId(offer), { offer, reason, at: unixNow() + (config.reportDelay ?? waitingTime()) });
    },
    reachOf(offer: Hex): ReportReach {
      if (comesFromFriend(offer)) return "nobody";
      if (!phone.value) return "no number";
      return pass.value?.signature === null ? "number used" : "others";
    },
    start() {
      const stops = [
        effect(() => {
          void [month.value, phone.value, settings.local.get("passKeys")];
          asking.wake();
        }),
        effect(() => {
          void pass.value;
          if (due.value.length > 0) sending.wake();
        }),
      ];
      return () => {
        for (const stop of stops) stop();
      };
    },
    stop() {
      asking.stop();
      sending.stop();
    },
  };
}
export type Reports = ReturnType<typeof createReports>;
