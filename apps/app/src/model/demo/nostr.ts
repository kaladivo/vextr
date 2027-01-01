import { byName, sorted } from "../list";
import type { Follow, Follows, NostrLogin, NostrModel, NostrProblem, NostrVia } from "../nostr";
import { fail, succeed } from "../outcome";
import { matches } from "../search";
import { FOLLOWS, LINKY, PRIVATE } from "./data/follows";
import { MY_NPUB } from "./scenarios";
import type { DemoState } from "./state";
import { getState, later, update, useDemo } from "./store";

const LINK_PROBLEMS: readonly NostrProblem[] = ["refused", "no answer", "unreachable", "unsupported", "directory unavailable", "offline"];

let extension: Extract<NostrLogin, { state: "signed out" }>["extension"] = "not here";

function signedOut(problem: NostrProblem | null) {
  update(({ me }) => ({ nostr: { state: "signed out", extension, problem }, me: { ...me, nostr: null } }));
}

function signIn(via: NostrVia, link: string | null, problem: NostrProblem | null = null) {
  const { nostr: before } = getState();
  if (before.state === "signed out") extension = before.extension;
  const waiting: NostrLogin = { state: "waiting", via, link, page: null };
  update({ nostr: waiting });
  later(3000, () => {
    if (getState().nostr !== waiting) return;
    if (problem) return signedOut(problem);
    update(({ me }) => ({
      nostr: { state: "signed in", via, npub: MY_NPUB },
      me: { ...me, nostr: { npub: MY_NPUB, via, isReachable: true, isElsewhere: false } },
    }));
    loadFollows();
  });
}

function loadFollows() {
  update({ follows: { state: "loading" } });
  later(1000, () => update({ follows: { state: "ready", all: FOLLOWS.map((follow) => ({ ...follow, isFriend: false })) } }));
}

function addFollows(more: readonly Follow[]) {
  update(({ follows: current }) => ({ follows: { state: "ready", all: [...(current.state === "ready" ? current.all : []), ...more] } }));
}

function follows({ follows: current }: DemoState, search: string): Follows {
  if (current.state !== "ready") return current;
  return {
    state: "ready",
    rows: sorted(current.all, byName).filter(({ name, npub }) => matches(search, [name, npub])),
    chosen: current.all.filter(({ chosen }) => chosen).length,
  };
}

export const nostr: NostrModel = {
  useLogin: () => useDemo(({ nostr: login }) => login),
  startSigner: () => signIn("signer", "nostrconnect://demo"),
  connectSignerLink(link) {
    const [, name] = link.trim().match(/^bunker:\/\/(.+)$/) ?? [];
    if (!name) return signedOut("invalid link");
    signIn("signer", null, LINK_PROBLEMS.find((problem) => problem.replace(/ /g, "-") === name) ?? null);
  },
  startExtension: () => signIn("extension", null),
  signInWithKey(key) {
    if (/^nsec1\w+$/.test(key.trim())) signIn("key", null);
    else signedOut("invalid key");
  },
  cancelLogin: () => signedOut(null),
  signOut: () => signedOut(null),

  useFollows: (search) => useDemo(follows, search),
  usePrivateLists: () => useDemo(({ privateLists }) => privateLists),
  retryFollows: loadFollows,
  openPrivateLists() {
    update(({ privateLists }) => ({ privateLists: { ...privateLists, access: "opening" } }));
    later(2000, () => {
      update(({ privateLists }) => ({ privateLists: { ...privateLists, access: "open" } }));
      addFollows(PRIVATE);
    });
  },
  findLinkyContacts() {
    update(({ privateLists }) => ({ privateLists: { ...privateLists, linky: "searching" } }));
    later(2000, () => {
      const { status, follows: current } = getState();
      const linky = status.offline ? "no answer" : current.state === "none" ? "nothing found" : "found";
      update(({ privateLists }) => ({ privateLists: { ...privateLists, linky } }));
      if (linky === "found") addFollows(LINKY);
    });
  },
  choose(ids, chosen) {
    update(({ follows: current }) =>
      current.state === "ready"
        ? { follows: { state: "ready", all: current.all.map((follow) => (ids.includes(follow.id) ? { ...follow, chosen } : follow)) } }
        : {},
    );
  },
  async addChosen() {
    const { follows: current, status, people } = getState();
    const chosen = current.state === "ready" ? current.all.filter((follow) => follow.chosen && !follow.isFriend) : [];
    if (chosen.length === 0) return fail("nobody chosen");
    if (status.offline) return fail("offline");
    const onVextr = chosen.filter((_, i) => i % 2 === 0);
    const ids = new Set(chosen.map(({ id }) => id));
    update({
      follows: { state: "ready", all: current.state === "ready" ? current.all.map((follow) => (ids.has(follow.id) ? { ...follow, chosen: false, isAdded: true } : follow)) : [] },
      people: [
        ...people,
        ...onVextr.map(({ id, name, npub }) => ({
          id,
          name,
          npub,
          number: null,
          leftOut: false,
          connects: false,
          friend: { sources: ["nostr"] as const, isWaiting: true, friendStep: null },
        })),
      ],
    });
    return succeed({ onVextr: onVextr.length, others: chosen.length - onVextr.length });
  },
};
