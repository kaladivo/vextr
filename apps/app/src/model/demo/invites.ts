import type { Invite, InvitesModel, MyCode } from "../invites";
import { fail, succeed } from "../outcome";
import type { Id } from "../shared";
import { DAY, newId, now } from "./data/make";
import { getState, later, update, useDemo } from "./store";

const LINK = /(?:vextr:|https?:\/\/[^\s/]+\/)(friend|club)[/#]([\w-]+)/;
const CLUB_RELAYS = ["relay.dilna.example", "relay2.vextr.example"];

export const webLink = (type: "friend" | "club", code: string) => `https://vextr.example/${type}#${code}`;

/** Codes that are not mine: `demo` is good, `expired` is not, `used` never gets an answer, and `known` is a friend. */
export function readInvite(text: string): Invite {
  const [, type, code] = text.match(LINK) ?? [];
  if (!code) return { type: "unknown" };
  const appLink = `vextr:${type}/${code}`;
  if (type === "friend") {
    const isOwn = code.startsWith("own");
    const friend = code === "known" ? (getState().people.find((person) => person.friend) ?? null) : null;
    const problem = isOwn ? "own code" : code === "expired" ? "expired" : null;
    return { type, link: webLink(type, code), appLink, name: isOwn ? "Terka" : (friend?.name ?? "Ondra K."), friend, problem };
  }
  const link = webLink("club", code);
  const mine = getState().clubs.find((club) => club.link === link);
  return mine
    ? { type: "club", link, appLink, name: mine.name, circle: mine.id, relays: CLUB_RELAYS, problem: "already in" }
    : { type: "club", link, appLink, name: "Dílna Vršovice", circle: `club-${code}`, relays: CLUB_RELAYS, problem: null };
}

function makeCode(name: string) {
  const code = newId("own");
  const myCode: MyCode = {
    state: "ready",
    name,
    link: webLink("friend", code),
    expiresAt: now() + DAY,
  };
  update({ myCode });
  later(DAY * 1000, () => {
    if (getState().myCode === myCode) update({ myCode: { ...myCode, state: "expired" } });
  });
}

/** Their app answered. */
const befriend = (id: Id) =>
  update(({ people }) => ({
    people: people.map((person) => (person.id === id && person.friend ? { ...person, friend: { ...person.friend, isWaiting: false } } : person)),
  }));

export const invites: InvitesModel = {
  useMyCode: () => useDemo(({ myCode }) => myCode),
  setMyName: (name) => (name.trim() ? makeCode(name.trim()) : update({ myCode: { state: "needs name" } })),
  newCode() {
    const { myCode } = getState();
    if (myCode.state !== "needs name") makeCode(myCode.name);
  },
  newLink: () => (getState().myCode.state === "needs name" ? null : webLink("friend", newId("own"))),
  read: readInvite,
  async addFriend(link, { nickname, myName }) {
    const invite = readInvite(link);
    if (invite.type !== "friend") return fail("unknown");
    if (invite.friend) return succeed(invite.friend);
    if (invite.problem) return fail(invite.problem);
    if (!nickname.trim() || !myName.trim()) return fail("no name");
    const friend = { id: newId("friend"), name: nickname.trim() };
    update(({ people }) => ({
      people: [
        ...people,
        { ...friend, number: null, npub: null, leftOut: false, connects: false, friend: { sources: ["qr"], isWaiting: true, friendStep: null } },
      ],
    }));
    if (!link.endsWith("used")) later(4000, () => befriend(friend.id));
    return succeed(friend);
  },
};
