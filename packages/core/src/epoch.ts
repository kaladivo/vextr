import { newId } from "./keys";
import type { RelayUrl } from "./net/url";
import type { Hex } from "./secp";
import { byText, sorted } from "./sorted";

/**
 * One generation of a key that must be replaced when someone loses access: a friend circle with its mailbox, or the
 * body key of an offer.
 */
export type Epoch = { readonly id: Hex; readonly time: number };

/** One of mine, with the relays that others were told to use for it. They never change, so other relays need another one. */
export type OwnEpoch = Epoch & { readonly relays: readonly RelayUrl[] };

/** The newest time, then the lowest id, so all my devices agree without talking. */
export function currentEpoch<T extends Epoch>(epochs: readonly T[]): T | null {
  return newestFirst(epochs)[0] ?? null;
}

export function newestFirst<T extends Epoch>(epochs: readonly T[]): T[] {
  return sorted(epochs, (a, b) => b.time - a.time || byText(a.id, b.id));
}

/** Always newer than the known epochs, even when the clock of this device is behind. */
export function startEpoch(known: readonly Epoch[], relays: readonly RelayUrl[], now: number): OwnEpoch {
  return { id: newId(), time: Math.max(now, (currentEpoch(known)?.time ?? 0) + 1), relays };
}

/** One relay in common is enough, so that adding or sorting relays does not send everything again. */
export function isReachable(epoch: OwnEpoch, myRelays: readonly RelayUrl[]): boolean {
  return epoch.relays.some((relay) => myRelays.includes(relay));
}
