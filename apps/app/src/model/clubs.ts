import type { Page } from "./market";
import type { Outcome, Reason } from "./outcome";
import type { Id, Photo, PhotoProblem, PickedPhoto } from "./shared";

export type ClubRow = {
  /** The same as `circle` of a connection and in filters and audiences. */
  readonly id: Id;
  readonly name: string;
  readonly picture: Photo | null;
};

/** Nobody knows the members, so there is no number of them. */
export type Club = ClubRow & {
  /** Content of the QR code. Whoever has it is a member, and it cannot be taken back. */
  readonly qr: string;
  readonly link: string;
  /** Active offers of mine that go there. Leaving takes them out of the club. */
  readonly myOffers: number;
};

export type ClubsModel = {
  /** By name. */
  useClubs(): readonly ClubRow[];
  useClub(id: Id): Page<"club", Club>;
  create(club: {
    readonly name: string;
    readonly picture: PickedPhoto | null;
  }): Promise<Outcome<Reason<"no name" | "name too long" | "offline" | PhotoProblem>, Id>>;
  /** Read the link with `invites.read` first. */
  join(link: string): Outcome<Reason<"unknown" | "already in">, Id>;
  leave(id: Id): void;
};
