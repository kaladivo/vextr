import { fail, succeed, done, type Outcome } from "../outcome";
import type { PhraseFailure, RestoreStep, SessionModel } from "../session";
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

function check(phrase: string): Outcome<PhraseFailure> {
  const words = phrase.trim().toLowerCase().split(/[^\p{Letter}]+/u).filter(Boolean);
  if (words.length !== 12) return { ok: false, reason: "wrong count", count: words.length };
  const unknown = words.find((word) => !/^[a-z]{3,8}$/.test(word) || word === "vextr");
  if (unknown) return { ok: false, reason: "unknown word", word: unknown };
  return words[11] === "zoo" ? fail("wrong words") : succeed(undefined);
}

export const session: SessionModel = {
  useSession: () => useDemo(({ session: current }) => current),
  lookAround: () => update({ session: { state: "ready" } }),
  async restore(phrase) {
    const outcome = check(phrase);
    if (!outcome.ok) return outcome;
    await wait(300);
    search();
    return done;
  },
  keepWaiting: search,
  startFresh: () => step({ type: "review contacts" }),
  finishRestore: () =>
    update(({ setup }) => ({
      session: { state: "ready" },
      isBackedUp: true,
      setup: setup.filter(({ type }) => type !== "recovery phrase"),
    })),
  cancelRestore: () => update(SCENARIOS.welcome()),
};
