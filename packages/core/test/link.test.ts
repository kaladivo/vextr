import { expect, test } from "bun:test";
import { newClubSecret, newFriendInvite, parseLink, toAppLink, toWebLink, type ClubInvite } from "../src/index";
import { key, NOW, RELAYS } from "./fixtures";

const { invite } = newFriendInvite(key(1).pk, "Áňa 🚲", RELAYS, NOW);
const club: ClubInvite = { type: "club", secret: newClubSecret(), name: "Bikers", relays: RELAYS };

test("both forms carry the same invite", () => {
  for (const value of [invite, club]) {
    expect(parseLink(toAppLink(value))).toEqual(value);
    expect(parseLink(toWebLink(value, "https://vextr.example/app/"))).toEqual(value);
  }
  expect(toAppLink(invite)).toStartWith("vextr:friend/");
  expect(toAppLink(invite).length).toBeLessThan(330);
});

test("the server of the web form never sees the secret", () => {
  const [sent = ""] = toWebLink(club, "https://vextr.example").split("#");
  expect(sent).toBe("https://vextr.example/club");
});

test("rejects damaged and foreign links", () => {
  const link = toAppLink(club);
  const swapped = link.replace("club", "friend");
  const bad = ["", "https://vextr.example/club", "vextr:club/", "vextr:other/abc", "https://example.com/#abc", swapped];
  for (const text of [...bad, link.slice(0, -9), `${link}!`]) expect(parseLink(text)).toBeNull();
});

