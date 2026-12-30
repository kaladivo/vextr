import type { Page } from "./market";
import type { Outcome, Reason } from "./outcome";
import type { Id } from "./shared";

export type ClubRow = {
  /** The same as `circle` of a connection and in filters and audiences. The picture is drawn from it. */
  readonly id: Id;
  readonly name: string;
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
  create(name: string): Outcome<Reason<"no name" | "name too long">, Id>;
  /** Read the link with `invites.read` first. */
  join(link: string): Outcome<Reason<"unknown" | "already in">, Id>;
  leave(id: Id): void;
};
