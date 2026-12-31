import { byName, sorted } from "../list";
import { done, fail, succeed } from "../outcome";
import type { Contacts, PhoneModel, SendProblem, Verification } from "../phone";
import { COUNTRIES } from "../phone";
import { matches } from "../search";
import { MINUTE, newId, now } from "./data/make";
import { offers, taxiOffers } from "./data/offers";
import { lookedUp } from "./data/people";
import type { DemoState, StoredPerson } from "./state";
import { getState, later, update, useDemo } from "./store";

/** By the last digits of the number. */
const SEND_PROBLEMS: Readonly<Record<string, SendProblem>> = {
  "001": "sms unavailable",
  "002": "daily limit",
  "003": "too many requests",
  "006": "too many codes",
  "007": "wrong clock",
  "004": "offline",
  "005": "failed",
};

const CODE_PROBLEMS = {
  "111111": "wrong code",
  "222222": "too many tries",
  "333333": "expired",
  "444444": "offline",
} as const;

const setVerification = (verification: Verification) => update({ verification });

function send(number: string) {
  const current = getState().verification;
  const problem = getState().status.offline ? "offline" : (SEND_PROBLEMS[number.slice(-3)] ?? null);
  const isLimited = problem === "too many requests" || problem === "too many codes";
  const sendAgainAt = now() + (isLimited ? 10 * MINUTE : MINUTE);
  setVerification(
    current.step === "code"
      ? { ...current, sending: true, problem: null }
      : { step: "number", sending: true, problem: null, sendAgainAt: null },
  );
  later(800, () => {
    if (!problem) setVerification({ step: "code", number, checking: false, sending: false, problem: null, sendAgainAt });
    else if (current.step === "code") setVerification({ ...current, sending: false, problem, sendAgainAt });
    else setVerification({ step: "number", sending: false, problem, sendAgainAt: isLimited ? sendAgainAt : null });
  });
}

const spaced = (digits: string) => digits.replace(/(\d{3})(?=\d)/g, "$1 ");

/** Finishes what `state.lookup` says. */
export function goOnLooking() {
  const { lookup } = getState();
  if (lookup.state !== "running") return;
  if (lookup.done < lookup.total) {
    update({ lookup: { ...lookup, done: Math.min(lookup.total, lookup.done + 32) } });
    later(400, goOnLooking);
    return;
  }
  update((state) => {
    const people = lookedUp(state.people);
    const isFirst = state.offers.length === 0;
    return {
      people,
      lookup: {
        state: "finished",
        onVextr: people.filter(({ friend }) => friend?.sources.includes("phone")),
        connecting: people.filter(({ connects, friend }) => connects && !friend).length,
      },
      ...(isFirst && { offers: [...offers(), ...taxiOffers()], crowded: new Set(["contact-taxi"]) }),
    };
  });
}

const lookupServers = () => {
  const { servers, verifier } = getState().network;
  return [...servers.directories, verifier].map(({ name }) => ({ name, answers: true }));
};

export function startLooking() {
  const total = getState().people.filter(({ number, leftOut }) => number !== null && !leftOut).length;
  const servers = lookupServers();
  update({ lookup: { state: "running", done: 0, total, servers } });
  later(400, goOnLooking);
}

function contacts({ contacts: state, people }: DemoState, search: string, isReview = false): Contacts {
  if (state !== "ready" && state !== "limited") return { state };
  const all = people.filter(({ number, friend }) => number !== null || (isReview && friend !== null));
  const rows = all.filter(({ name, number }) => matches(search, [name, number ?? "", number?.replace(/\s/g, "") ?? ""]));
  return {
    state: "ready",
    limited: state === "limited",
    rows: isReview
      ? sorted(rows, (a, b) => Number(!a.friend) - Number(!b.friend) || byName(a, b)).map((row) => ({ ...row, leftOut: true, isFriend: row.friend !== null }))
      : sorted(rows, (a, b) => Number(b.leftOut) - Number(a.leftOut) || byName(a, b)),
    selected: all.filter(({ leftOut }) => !leftOut).length,
    total: all.length,
  };
}

function addPeople(added: readonly StoredPerson[]) {
  update(({ people }) => {
    const known = new Set(people.map(({ id }) => id));
    return { contacts: "ready", people: [...people, ...added.filter(({ id }) => !known.has(id))] };
  });
}

function importNumbers(numbers: readonly { readonly name: string; readonly number: string }[]) {
  addPeople(numbers.map((entry) => ({ id: newId("contact"), ...entry, npub: null, leftOut: false, connects: false, friend: null })));
}

function leaveOut(chosen: readonly string[] | "everyone", leftOut: boolean) {
  const ids = chosen === "everyone" ? null : new Set(chosen);
  update(({ people }) => ({
    people: people.map((person) =>
      person.number !== null && person.leftOut !== leftOut && (!ids || ids.has(person.id)) ? { ...person, leftOut } : person,
    ),
  }));
}

const looksLikeNumber = (text: string) => /^(\+|00)?\d{9,14}$/.test(text.replace(/[\s-]/g, ""));

export const phone: PhoneModel = {
  useVerification: () => useDemo(({ verification }) => verification),
  checkNumber(country, typed) {
    const { callingCode = "" } = COUNTRIES.find(({ id }) => id === country) ?? {};
    const digits = typed.replace(/[\s()-]/g, "").replace(/^00/, "+");
    if (/^\d{9}$/.test(digits)) return succeed(`${callingCode} ${spaced(digits)}`);
    const known = COUNTRIES.find((item) => digits.startsWith(item.callingCode));
    if (known && digits.length === 13) return succeed(`${known.callingCode} ${spaced(digits.slice(4))}`);
    return fail(digits.startsWith("+") && !known ? "country not supported" : "invalid number");
  },
  sendCode: send,
  sendCodeAgain() {
    const { verification } = getState();
    if (verification.step === "code") send(verification.number);
  },
  confirmCode(code) {
    const { verification } = getState();
    if (verification.step !== "code") return;
    const { number } = verification;
    setVerification({ ...verification, checking: true, problem: null });
    later(800, () => {
      const problem = code in CODE_PROBLEMS ? CODE_PROBLEMS[code as keyof typeof CODE_PROBLEMS] : null;
      if (problem) return setVerification({ ...verification, checking: false, problem });
      update(({ me }) => {
        const others = me.phones.filter((mine) => mine.number !== number);
        const verified = { id: newId("phone"), number, verified: true, isMain: !others.some(({ isMain }) => isMain) };
        return { verification: { step: "verified", number }, me: { ...me, phones: [...others, verified] } };
      });
    });
  },
  changeNumber: () => setVerification({ step: "number", sending: false, problem: null, sendAgainAt: null }),

  useContacts: (search) => useDemo(contacts, search),
  readContacts() {
    update({ contacts: "loading" });
    later(800, () => addPeople(getState().addressBook));
  },
  chooseContacts: () => addPeople(getState().addressBook),
  importContacts(vcf) {
    if (!/BEGIN:VCARD/i.test(vcf)) return fail("unreadable file");
    const cards = vcf.split(/BEGIN:VCARD/i).slice(1);
    const numbers = cards.flatMap((card) => {
      const name = card.match(/^FN[^:]*:(.+)$/im)?.[1]?.trim();
      const number = card.match(/^TEL[^:]*:(.+)$/im)?.[1]?.trim();
      return number && looksLikeNumber(number) ? [{ name: name ?? number, number }] : [];
    });
    if (numbers.length === 0) return fail("no numbers");
    importNumbers(numbers);
    return done;
  },
  typeContacts(lines) {
    const entries = lines
      .split("\n")
      .map((line) => line.split(",").map((part) => part.trim()))
      .flatMap(([number = "", name]) => (number ? [{ number, name: name || number }] : []));
    const wrong = entries.filter(({ number }) => !looksLikeNumber(number)).map(({ number }) => number);
    if (wrong.length > 0) return { ok: false, reason: "invalid numbers", numbers: wrong };
    importNumbers(entries);
    return done;
  },
  leaveOut,
  useReview: (search) => useDemo(contacts, search, true),
  finishReview(chosen) {
    const isChosen = new Set(chosen);
    update(({ people }) => ({
      people: people.map((person) => (isChosen.has(person.id) ? { ...person, leftOut: false } : { ...person, leftOut: true, friend: null })),
    }));
  },

  useLookup: () => useDemo(({ lookup }) => lookup),
  startLookup: startLooking,
  retryLookup() {
    const { lookup } = getState();
    if (lookup.state !== "waiting" && lookup.state !== "limit reached") return startLooking();
    const servers = lookupServers();
    update({ lookup: { state: "running", done: lookup.done, total: lookup.total, servers } });
    later(400, goOnLooking);
  },
};
