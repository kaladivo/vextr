import { MAX_NAME } from "@vextr/core";
import type { Club, ClubRow, ClubsModel } from "../clubs";
import { byName, sorted } from "../list";
import type { Page } from "../market";
import { fail, succeed } from "../outcome";
import type { Id } from "../shared";
import { newId } from "./data/make";
import { readInvite } from "./invites";
import type { DemoState } from "./state";
import { update, useDemo } from "./store";

const rows = ({ clubs: all }: DemoState): readonly ClubRow[] =>
  sorted(all.map(({ id, name }) => ({ id, name })), byName);

function clubPage({ clubs: all, myOffers, isLoading }: DemoState, id: Id): Page<"club", Club> {
  const club = all.find((item) => item.id === id);
  if (!club) return { state: isLoading ? "loading" : "gone" };
  const sharedHere = myOffers.filter(({ status, audience }) => status === "active" && audience.clubs.includes(id));
  return { state: "ready", club: { ...club, myOffers: sharedHere.length } };
}

function add(name: string, id = newId("club"), qr = `vextr:club/${id}`): Id {
  update(({ clubs: all }) => ({
    clubs: [...all, { id, name, qr, link: `https://vextr.example/club#${id}` }],
  }));
  return id;
}

export const clubs: ClubsModel = {
  useClubs: () => useDemo(rows),
  useClub: (id) => useDemo(clubPage, id),
  create(name) {
    if (!name.trim()) return fail("no name");
    if (name.trim().length > MAX_NAME) return fail("name too long");
    return succeed(add(name.trim()));
  },
  join(link) {
    const invite = readInvite(link);
    if (invite.type !== "club") return fail("unknown");
    if (invite.problem) return fail(invite.problem);
    return succeed(add(invite.name, invite.circle, invite.link));
  },
  leave(id) {
    update(({ clubs: all, myOffers, offers }) => ({
      clubs: all.filter((club) => club.id !== id),
      myOffers: myOffers.map((offer) => ({
        ...offer,
        audience: { ...offer.audience, clubs: offer.audience.clubs.filter((club) => club !== id) },
      })),
      offers: offers.flatMap((offer) => {
        const connections = offer.connections.filter((item) => item.via !== "club" || item.circle !== id);
        if (connections.length === offer.connections.length) return [offer];
        return connections.length > 0 ? [{ ...offer, connections }] : [];
      }),
    }));
  },
};
