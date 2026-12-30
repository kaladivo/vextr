import type { AccountModel } from "./account";
import type { AppModel } from "./app";
import type { ChatsModel } from "./chats";
import type { ClubsModel } from "./clubs";
import type { DraftsModel } from "./drafts";
import type { InvitesModel } from "./invites";
import type { MarketModel } from "./market";
import type { NetworkModel } from "./network";
import type { NostrModel } from "./nostr";
import type { OffersModel } from "./offers";
import type { PeopleModel } from "./people";
import type { PhoneModel } from "./phone";
import type { PhotosModel } from "./photos";
import type { PlacesModel } from "./places";
import type { PricesModel } from "./prices";
import type { RevealModel } from "./reveal";
import type { SessionModel } from "./session";

/** Everything a screen can read and do. The demo and the engine both implement it. */
export type Model = {
  readonly app: AppModel;
  readonly session: SessionModel;
  readonly phone: PhoneModel;
  readonly nostr: NostrModel;
  readonly invites: InvitesModel;
  readonly market: MarketModel;
  readonly offers: OffersModel;
  readonly drafts: DraftsModel;
  readonly chats: ChatsModel;
  readonly reveal: RevealModel;
  readonly people: PeopleModel;
  readonly clubs: ClubsModel;
  readonly account: AccountModel;
  readonly network: NetworkModel;
  readonly prices: PricesModel;
  readonly photos: PhotosModel;
  readonly places: PlacesModel;
};
