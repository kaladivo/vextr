import { afterEach } from "bun:test";
import { createPool, nobleSecp, type Pool, type PoolOptions, type Timing } from "../../src/index";
import { startFakeRelay, type FakeRelay, type FakeRelayOptions } from "./fake-relay";
import { FAST } from "./fixtures";

const cleanups: (() => unknown)[] = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).toReversed()) await cleanup();
});

export function relay(options?: FakeRelayOptions): FakeRelay {
  const started = startFakeRelay(options);
  cleanups.push(started.stop);
  return started;
}

export function pool(timing: Partial<Timing> = {}, options: Partial<PoolOptions> = {}): Pool {
  const created = createPool({ secp: nobleSecp, timing: { ...FAST, ...timing }, ...options });
  cleanups.push(created.close);
  return created;
}

export * from "./fixtures";
