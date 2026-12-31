import { done, fail } from "../outcome";
import type { RestoreStep, SessionModel } from "../session";
import { foundIn, SCENARIOS } from "./scenarios";
import { later, update, useDemo, wait } from "./store";

const step = (next: RestoreStep) => update({ session: { state: "restoring", step: next } });

function search() {
  step({ type: "searching" });
  later(3000, () => {
    const account = SCENARIOS.market();
    update({ ...account, session: { state: "restoring", step: foundIn(account) } });
  });
}

export const session: SessionModel = {
  useSession: () => useDemo(({ session: current }) => current),
  lookAround: () => update({ session: { state: "rules" } }),
  agreeToRules: () => update({ session: { state: "ready" } }),
  async restore(recoveryKey) {
    if (!/^\s*vextr1/i.test(recoveryKey)) return fail("invalid");
    await wait(300);
    search();
    return done;
  },
  keepWaiting: search,
  startFresh: () => step({ type: "review contacts" }),
  finishRestore: () =>
    update(({ setup }) => ({
      session: { state: "rules" },
      isBackedUp: true,
      setup: setup.filter(({ type }) => type !== "recovery key"),
    })),
  cancelRestore: () => update(SCENARIOS.welcome()),
  async erase() {
    await wait(3000);
    return done;
  },
};
