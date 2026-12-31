import type { EraseProblem } from "@/model/session";
import { type Outcome, done, fail, type Reason } from "@/model/outcome";
import type { Config } from "./config";
import type { Device } from "./device/device";
import { createParts } from "./parts";
import { until } from "./reactive";
import { createSession } from "./session";

/** Finding other sync servers in the account starts the search once more. */
const LONGEST_SEARCH = 60_000;

/** Restores an account next to the one of this device, only to delete it. */
export async function eraseAccount(config: Config, device: Device, recoveryKey: string): Promise<Outcome<Reason<EraseProblem>>> {
  const session = createSession(createParts(config, withoutTraces(device)), () => () => {});
  await session.start();
  const restored = await session.restore(recoveryKey);
  if (!restored.ok) return restored;
  const step = () => (session.stage.value.state === "restoring" ? session.stage.value.step.type : null);
  await until(() => step() !== "searching" || session.blocked.value !== null, LONGEST_SEARCH);
  const found = step();
  if (found === "found" || found === "review contacts") return (await session.erase()) ? done : fail("incomplete");
  await session.cancelRestore();
  return fail(found === "nothing yet" ? "nothing found" : "unreachable");
}

/** Keeps the account in memory, and leaves alone what belongs to the account of this device. */
function withoutTraces(device: Device): Device {
  const secrets = new Map<string, string>();
  return {
    ...device,
    secrets: {
      read: async (name) => secrets.get(name) ?? null,
      write: async (name, value) => void secrets.set(name, value),
      remove: async (name) => void secrets.delete(name),
    },
    openDatabase: (secret) => device.openDatabase(secret, { memoryOnly: true }),
    claim: async () => true,
    notifications: { ...device.notifications, show() {}, plan() {}, clear() {}, onOpened() {} },
    photos: { ...device.photos, clear() {} },
    push: null,
    runInBackground() {},
  };
}
