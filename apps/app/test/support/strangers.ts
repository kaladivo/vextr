import { hexToBytes, jobWrap, newOffer, newRoot, startEpoch, unixNow, type Circle, type Job, type NostrEvent } from "@vextr/core";
import { bike } from "../../../../packages/core/test/fixtures";
import type { Config } from "@/engine/config";
import { createState } from "@/engine/state";
import { loadTables } from "@/engine/storage/tables";
import { secp } from "@vextr/native-crypto";
import type { Person } from "./person";

/** The circles of all contacts this person has looked up. */
export async function contactCircles({ cloud, secrets }: Person, config: Config): Promise<readonly Circle[]> {
  const state = createState(config);
  state.database.value = cloud.open();
  state.root.value = hexToBytes(secrets.get("vextr.root") ?? "");
  await loadTables(state.tables, state.requiredDatabase());
  return state.network.value.contacts.map(({ circle }) => circle);
}

/** What relays hold after `count` people posted one offer each. Every offer goes to one of `circles`. */
export function strangersOffers(circles: readonly Circle[], { roles }: Config, count: number): NostrEvent[] {
  const now = unixNow();
  const relays = roles.market;
  return Array.from({ length: count }).flatMap((_, i) => {
    const circle = circles[i % circles.length];
    if (!circle) return [];
    const root = newRoot();
    const [generation, offer] = [startEpoch([], relays, now), newOffer({ ...bike, title: `Kolo ${i}`, relays }, now)];
    const target = { type: "contact" as const, pubkey: circle.key.pk, owner: circle.key.pk, macKey: circle.macKey, relays };
    const jobs: Job[] = [
      { type: "body", offer, generation, relays },
      { type: "pointer", offer, generation, target, relays },
    ];
    return jobs.map((job) => jobWrap(secp, root, job, now));
  });
}
