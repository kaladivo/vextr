import { friendCircle, type Circle, type EpochKeys, type TargetType } from "./circle";
import { isMutual, type Friend } from "./friend";
import type { Identifier } from "./identifier";
import type { RelayUrl } from "./net/url";
import type { Hex, Secp } from "./secp";
import type { RequestRoute } from "./request";
import { byText, sorted } from "./sorted";

/** Why somebody's post could reach me, or why my post could reach them. */
export type Route =
  /** My friend circle or my mailbox. The two are never told apart on screen. */
  | { readonly via: "own" }
  | { readonly via: "own number" }
  /** We both saved the same number. Its owner vouches for nobody and may not use Vextr. */
  | { readonly via: "contact"; readonly identifier: Identifier }
  /** The friend circle of one of my friends, named by the friend's discovery key. */
  | { readonly via: "friend"; readonly peer: Hex }
  | { readonly via: "club"; readonly club: Hex };

/** A key I read offers with, and where. */
export type Reader = {
  readonly type: TargetType;
  readonly circle: Circle;
  readonly relays: readonly RelayUrl[];
  readonly route: Route;
};

/** Where one pointer goes. */
export type Target = {
  readonly type: TargetType;
  readonly pubkey: Hex;
  /** Stays the same when a friend changes the circle: the friend's discovery key, or `pubkey` for the other types. */
  readonly owner: Hex;
  readonly macKey: Uint8Array;
  readonly relays: readonly RelayUrl[];
};

/** Who and what this account can reach. Contains only people who were not removed. */
export type Network = {
  /** From `epochsToRead`, with the relays of each epoch. */
  readonly own: readonly (EpochKeys & { readonly relays: readonly RelayUrl[] })[];
  readonly ownNumbers: readonly Circle[];
  /** Saved numbers without my own. An excluded one is read but never posted to, also not as a friend. */
  readonly contacts: readonly {
    readonly identifier: Identifier;
    readonly circle: Circle;
    readonly excluded: boolean;
  }[];
  /** From `networkFriends`. */
  readonly friends: readonly {
    readonly peer: Hex;
    /** Null for a friend added by QR code. */
    readonly identifier: Identifier | null;
    readonly circle: Circle;
    readonly mailbox: Hex;
    readonly relays: readonly RelayUrl[];
  }[];
  readonly clubs: readonly { readonly circle: Circle; readonly relays: readonly RelayUrl[] }[];
  /** The offer relays of the app, and those of directories I added. My own relays must not be here, or strangers would not meet. */
  readonly marketRelays: readonly RelayUrl[];
};

/** Who should see an offer. Clubs, named by their circle key, come on top of the people, or stand alone. */
export type Audience = { readonly to: "friends" | "friends of friends" | null; readonly clubs: readonly Hex[] };

/** Readers ask all recommended relays, so any two of them are enough. */
const RELAYS_PER_CONTACT = 2;

export function networkFriends(secp: Secp, friends: readonly Friend[]): Network["friends"] {
  return friends.filter(isMutual).map(({ peer, identifier, grant }) => ({
    peer,
    identifier,
    circle: friendCircle(secp, grant.seed, grant.mailbox),
    mailbox: grant.mailbox,
    relays: grant.relays,
  }));
}

function toTarget(type: TargetType, circle: Circle, relays: readonly RelayUrl[], owner = circle.key.pk): Target {
  return { type, pubkey: circle.key.pk, owner, macKey: circle.macKey, relays };
}

export function targetsFor({ to, clubs }: Audience, network: Network): Target[] {
  return [
    ...peopleTargets(to, network),
    ...network.clubs
      .filter(({ circle }) => clubs.includes(circle.key.pk))
      .map(({ circle, relays }) => toTarget("club", circle, relays)),
  ];
}

function peopleTargets(to: Audience["to"], network: Network): Target[] {
  const excluded = new Set(network.contacts.flatMap((contact) => (contact.excluded ? [contact.identifier] : [])));
  const friends = network.friends.filter(({ identifier }) => !identifier || !excluded.has(identifier));
  switch (to) {
    case "friends":
      return friends.map(({ peer, circle, mailbox, relays }) => ({
        ...toTarget("mailbox", circle, relays, peer),
        pubkey: mailbox,
      }));
    case "friends of friends":
      return [
        ...network.contacts
          .filter((contact) => !contact.excluded)
          .map(({ circle }) => toTarget("contact", circle, network.marketRelays.slice(0, RELAYS_PER_CONTACT))),
        ...friends.map(({ peer, circle, relays }) => toTarget("friend", circle, relays, peer)),
      ];
    case null:
      return [];
  }
}

/** Every key to subscribe to for offers. */
export function readersFor(network: Network): Reader[] {
  const contact = (circle: Circle, route: Route): Reader => ({
    type: "contact",
    circle,
    relays: network.marketRelays,
    route,
  });
  return [
    ...network.own.flatMap(({ circle, mailbox, relays }): Reader[] => [
      { type: "friend", circle, relays, route: { via: "own" } },
      { type: "mailbox", circle: { key: mailbox, macKey: circle.macKey }, relays, route: { via: "own" } },
    ]),
    ...network.ownNumbers.map((circle) => contact(circle, { via: "own number" })),
    ...network.contacts.map(({ identifier, circle }) => contact(circle, { via: "contact", identifier })),
    ...network.friends.map(({ peer, circle, relays }): Reader => ({
      type: "friend",
      circle,
      relays,
      route: { via: "friend", peer },
    })),
    ...network.clubs.map(({ circle, relays }): Reader => ({
      type: "club",
      circle,
      relays,
      route: { via: "club", club: circle.key.pk },
    })),
  ];
}

/** Where a message to a `D` key goes: one relay its owner reads and one that every client reads. */
export function inboxRelaysFor(theirs: readonly RelayUrl[], recommended: readonly RelayUrl[]): RelayUrl[] {
  const [named] = theirs;
  const common = recommended.find((relay) => relay !== named);
  return [named, common].flatMap((relay) => relay ?? []);
}

const CLOSEST_FIRST: readonly (Route | RequestRoute)["via"][] = ["own", "own number", "friend", "contact", "club", "unproven"];

/** The order does not depend on which pointer came first, so a card says the same names every time. */
export function closestFirst<R extends Route | RequestRoute>(routes: readonly R[]): R[] {
  return sorted(
    routes,
    (a, b) => CLOSEST_FIRST.indexOf(a.via) - CLOSEST_FIRST.indexOf(b.via) || byText(JSON.stringify(a), JSON.stringify(b)),
  );
}

/** English wording of the spec. `nameOf` returns the name from my own contacts, friends or clubs. */
export function routeText(route: Route | RequestRoute, nameOf: (id: Identifier | Hex) => string): string {
  switch (route.via) {
    case "own":
      return "Your friend";
    case "own number":
      return "Has your number";
    case "contact":
      return `You both have ${nameOf(route.identifier)}'s number`;
    case "friend":
      return `Also a friend of ${nameOf(route.peer)}`;
    case "club":
      return `Member of ${nameOf(route.club)}`;
    case "unproven":
      return "No proven connection";
  }
}
