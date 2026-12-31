import { MAX_NAME } from "@vextr/core";
import type { AccountModel, Me } from "../account";
import { done, fail, succeed } from "../outcome";
import { keepPhoto } from "./photos";
import { SCENARIOS } from "./scenarios";
import { getState, update, useDemo, wait } from "./store";

/** Words from the BIP-39 list without a valid checksum, so nobody can use them for real. */
const WORDS = ["lamp", "river", "orange", "bicycle", "window", "garden", "tiger", "pencil", "ocean", "bread", "forest", "salt"];

const changeMe = (change: Partial<Me>) => update(({ me }) => ({ me: { ...me, ...change } }));

export const account: AccountModel = {
  useMe: () => useDemo(({ me }) => me),
  setName(name) {
    if (name.trim().length > MAX_NAME) return fail("too long");
    changeMe({ name: name.trim() || null });
    return done;
  },
  async setPhoto(picked) {
    const kept = picked ? keepPhoto(picked) : succeed(null);
    if (!kept.ok) return kept;
    changeMe({ photo: kept.value });
    return done;
  },
  setMainPhone: (id) => changeMe({ phones: getState().me.phones.map((phone) => ({ ...phone, isMain: phone.id === id })) }),
  removePhone(id) {
    const rest = getState().me.phones.filter((phone) => phone.id !== id);
    const hasMain = rest.some(({ isMain }) => isMain);
    changeMe({ phones: hasMain ? rest : rest.map((phone, i) => ({ ...phone, isMain: i === 0 })) });
  },

  useBackedUp: () => useDemo(({ isBackedUp }) => isBackedUp),
  readPhrase: async () => succeed(WORDS),
  pickWordsToCheck: () => [3, 7, 11],
  async checkWords(typed) {
    const positions = typed
      .filter(({ position, word }) => WORDS[position - 1] !== word.trim().toLowerCase())
      .map(({ position }) => position);
    if (positions.length > 0) return { ok: false, reason: "no match", positions };
    update(({ setup }) => ({ isBackedUp: true, setup: setup.filter(({ type }) => type !== "recovery phrase") }));
    return done;
  },

  useNotifications: () => useDemo(({ notifications }) => notifications),
  async setNotifications(on) {
    const { access } = getState().notifications;
    if (on && access === "denied") return fail("denied");
    update(({ notifications, setup }) => ({
      notifications: { ...notifications, isOn: on, access: on ? "allowed" : access },
      setup: on ? setup.filter(({ type }) => type !== "notifications") : setup,
    }));
    return done;
  },
  setNoticeType(type, on) {
    update(({ notifications }) => ({ notifications: { ...notifications, types: { ...notifications.types, [type]: on } } }));
  },

  usePreferences: () => useDemo(({ preferences }) => preferences),
  setPreferences(changes) {
    update(({ preferences, filters }) => ({
      preferences: { ...preferences, ...changes },
      filters: changes.currency ? { ...filters, price: { ...filters.price, currency: changes.currency } } : filters,
    }));
  },

  useAbout: () => useDemo(({ about }) => about),
  exportDiagnostics: async () => succeed("vextr 0.1.0 (demo)\nrelays 3 of 3\ndirectories 2 of 2\nqueued 0"),
  async deleteAccount(options) {
    await wait(800);
    if (getState().status.offline && !options?.anyway) return fail("offers not ended");
    update(SCENARIOS.welcome());
    return done;
  },
};
