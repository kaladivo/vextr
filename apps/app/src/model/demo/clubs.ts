import { MAX_NAME } from "@vextr/core";
import type { Club, ClubRow, ClubsModel } from "../clubs";
import { byName, sorted } from "../list";
import type { Page } from "../market";
import { fail, succeed } from "../outcome";
import type { Id, Photo } from "../shared";
import { newId } from "./data/make";
import { readInvite } from "./invites";
import { keepPhoto } from "./photos";
import type { DemoState } from "./state";
import { getState, update, useDemo } from "./store";

const rows = ({ clubs: all }: DemoState): readonly ClubRow[] =>
  sorted(all.map(({ id, name, picture }) => ({ id, name, picture })), byName);

function clubPage({ clubs: all, myOffers, isLoading }: DemoState, id: Id): Page<"club", Club> {
  const club = all.find((item) => item.id === id);
  if (!club) return { state: isLoading ? "loading" : "gone" };
  const sharedHere = myOffers.filter(({ status, audience }) => status === "active" && audience.clubs.includes(id));
  return { state: "ready", club: { ...club, myOffers: sharedHere.length } };
}

function add(name: string, picture: Photo | null, qr?: string): Id {
  const id = newId("club");
  update(({ clubs: all }) => ({
    clubs: [...all, { id, name, picture, qr: qr ?? `vextr:club/${id}`, link: `https://vextr.example/club#${id}` }],
  }));
  return id;
}

export const clubs: ClubsModel = {
  useClubs: () => useDemo(rows),
  useClub: (id) => useDemo(clubPage, id),
  async create({ name, picture }) {
    if (!name.trim()) return fail("no name");
    if (name.trim().length > MAX_NAME) return fail("name too long");
    if (!picture) return succeed(add(name.trim(), null));
    if (getState().status.offline) return fail("offline");
    const kept = keepPhoto(picture);
    return kept.ok ? succeed(add(name.trim(), kept.value)) : kept;
  },
  join(link) {
    const invite = readInvite(link);
    if (invite.type !== "club") return fail("unknown");
    if (invite.problem) return fail(invite.problem);
    return succeed(add(invite.name, invite.picture, invite.link));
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
