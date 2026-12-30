import { batch } from "@preact/signals-core";
import { bytesToHex, hexToBytes, MAX_NAME, newClubSecret, parseLink, toAppLink, toWebLink, type ClubInvite } from "@vextr/core";
import type { Club, ClubRow, ClubsModel } from "@/model/clubs";
import { byName, sorted } from "@/model/list";
import type { Page } from "@/model/market";
import { fail, succeed } from "@/model/outcome";
import type { Parts } from "../parts";
import { useValue, view, viewOf } from "../reactive";
import { rowId, type RowOf, type StoredPicture } from "../storage/tables";
import type { MyOffersView } from "./myOffers";
import type { OfferCards } from "./offerCards";

export const clubRowId = (secret: Uint8Array) => rowId("club", bytesToHex(secret));

export function createClubs({ state, photos, relays }: Parts, cards: OfferCards, myOffers: MyOffersView) {
  const { tables, clubs, clubCircle, config } = state;
  const idOf = (club: RowOf<"club">) => clubCircle(club).key.pk;
  const rowOf = (club: RowOf<"club">): ClubRow => ({ id: idOf(club), name: club.name, picture: cards.clubPicture(idOf(club)) });
  const rows = view(() => sorted(clubs.value.map(rowOf), byName));

  const pageOf = viewOf((id: string): Page<"club", Club> => {
    const club = clubs.value.find((known) => idOf(known) === id);
    if (!club) return { state: "gone" };
    const invite: ClubInvite = { type: "club", secret: hexToBytes(club.secret), name: club.name, relays: club.relays };
    return {
      state: "ready",
      club: { ...rowOf(club), qr: toAppLink(invite), link: toWebLink(invite, config.webApp), myOffers: myOffers.inClub(id).length },
    };
  });

  function add(secret: Uint8Array, club: { readonly name: string; readonly relays: readonly string[]; readonly picture: StoredPicture | null }) {
    const id = clubRowId(secret);
    tables.club.put(id, { ...club, secret: bytesToHex(secret), left: false });
    relays.follow();
    const row = tables.club.get(id);
    return row ? idOf(row) : id;
  }

  const model: ClubsModel = {
    useClubs: () => useValue(rows),
    useClub: (id) => useValue(pageOf(id)),
    async create({ name: typed, picture }) {
      const name = typed.trim();
      if (!name) return fail("no name");
      if (name.length > MAX_NAME) return fail("name too long");
      const kept = picture ? await photos.toPicture(picture) : null;
      if (kept && !kept.ok) return kept;
      return succeed(add(newClubSecret(), { name, relays: state.myRelays.value, picture: kept?.value ?? null }));
    },
    join(link) {
      const invite = parseLink(link);
      if (invite?.type !== "club") return fail("unknown");
      if (tables.club.get(clubRowId(invite.secret))?.left === false) return fail("already in");
      return succeed(add(invite.secret, { name: invite.name, relays: invite.relays, picture: null }));
    },
    leave(id) {
      const club = clubs.peek().find((known) => idOf(known) === id);
      if (!club) return;
      batch(() => {
        myOffers.takeOut(id);
        tables.club.change(club.id, { left: true });
      });
    },
  };
  return { model };
}
