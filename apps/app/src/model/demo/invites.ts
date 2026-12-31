import type { Invite, InvitesModel, MyCode } from "../invites";
import { fail, succeed } from "../outcome";
import { MINUTE, newId, now } from "./data/make";
import { getState, later, update, useDemo } from "./store";

const FRIEND = /^vextr:friend\/([\w-]+)$/;
const CLUB_RELAYS = ["relay.dilna.example", "relay2.vextr.example"];
const CLUB = /^vextr:club\/([\w-]+)$/;

/** Codes that are not mine: `demo` is good, `expired` and `known` have a problem. */
export function readInvite(text: string): Invite {
  const link = text.trim();
  const [, friend] = link.match(FRIEND) ?? [];
  if (friend) {
    const isOwn = friend.startsWith("own");
    const problem = isOwn ? "own code" : friend === "expired" ? "expired" : friend === "known" ? "already friends" : null;
    return { type: "friend", link, name: isOwn ? "Terka" : "Ondra K.", problem };
  }
  const [, club] = link.match(CLUB) ?? [];
  if (!club) return { type: "unknown" };
  const mine = getState().clubs.find(({ qr }) => qr === link);
  return mine
    ? { type: "club", link, name: mine.name, circle: mine.id, relays: CLUB_RELAYS, problem: "already in" }
    : { type: "club", link, name: "Dílna Vršovice", circle: `club-${club}`, relays: CLUB_RELAYS, problem: null };
}

function makeCode(name: string) {
  const code = newId("own");
  const myCode: MyCode = {
    state: "ready",
    name,
    qr: `vextr:friend/${code}`,
    link: `https://vextr.example/friend#${code}`,
    expiresAt: now() + 15 * MINUTE,
  };
  update({ myCode });
  later(15 * MINUTE * 1000, () => {
    if (getState().myCode === myCode) update({ myCode: { ...myCode, state: "expired" } });
  });
}

export const invites: InvitesModel = {
  useMyCode: () => useDemo(({ myCode }) => myCode),
  setMyName: (name) => (name.trim() ? makeCode(name.trim()) : update({ myCode: { state: "needs name" } })),
  newCode() {
    const { myCode } = getState();
    if (myCode.state !== "needs name") makeCode(myCode.name);
  },
  read: readInvite,
  async addFriend(link, { nickname, myName }) {
    const invite = readInvite(link);
    if (invite.type !== "friend") return fail("unknown");
    if (invite.problem) return fail(invite.problem);
    if (!nickname.trim() || !myName.trim()) return fail("no name");
    const friend = { id: newId("friend"), name: nickname.trim() };
    update(({ people }) => ({
      people: [
        ...people,
        { ...friend, number: null, npub: null, leftOut: false, connects: false, friend: { sources: ["qr"], isWaiting: false } },
      ],
    }));
    return succeed(friend);
  },
  appLink: "https://vextr.example",
};
