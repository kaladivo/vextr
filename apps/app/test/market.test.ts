import { afterAll, beforeAll, expect, test } from "bun:test";
import { noFilters } from "@/model/filters";
import { meet, publish } from "./support/offers";
import { createPerson, eventually, lookAround, type Person } from "./support/person";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());

/** The guest looks at the market with one offer of the host. */
async function lookAtOffer() {
  const [host, guest] = [createPerson(servers.config), createPerson(servers.config)];
  await Promise.all([host, guest].map(lookAround));
  await meet(host, guest);
  const first = publish(host, "Kolo", { to: "friends" });
  await eventually(() => listOf(guest).includes("Kolo"), "the first offer");
  return { host, guest, first };
}
const listOf = (person: Person) => person.market.useMarket().rows.flatMap((row) => (row.type === "offer" ? [row.offer.title] : []));

test("a new offer waits behind the button while there is a list", async () => {
  const { host, guest } = await lookAtOffer();
  publish(host, "Stůl", { to: "friends" });
  await eventually(() => guest.market.useMarket().newOffers === 1, "the button");
  expect(listOf(guest)).toEqual(["Kolo"]);
});

test("a new offer shows at once when all others have ended", async () => {
  const { host, guest, first } = await lookAtOffer();
  host.offers.end(first);
  await eventually(() => guest.market.useMarket().empty === "no offers", "the end");
  publish(host, "Stůl", { to: "friends" });
  await eventually(() => listOf(guest).includes("Stůl"), "the new offer");
});

test("a waiting offer shows when the last one of the list ends or is hidden", async () => {
  for (const leave of ["end", "hide"]) {
    const { host, guest, first } = await lookAtOffer();
    publish(host, "Stůl", { to: "friends" });
    await eventually(() => guest.market.useMarket().newOffers === 1, "the button");
    if (leave === "end") host.offers.end(first);
    else guest.market.hide(guest.market.useMarket().rows[0]?.id ?? "", true);
    await eventually(() => listOf(guest).join() === "Stůl", `the waiting offer after ${leave}`);
  }
});

test("a new offer shows at once when the filters fit nothing else", async () => {
  const { host, guest } = await lookAtOffer();
  guest.market.setFilters({ ...noFilters("CZK"), search: "stůl" });
  expect(guest.market.useMarket().empty).toBe("all filtered");
  publish(host, "Stůl", { to: "friends" });
  await eventually(() => listOf(guest).includes("Stůl"), "the new offer");
});

test("a new offer for an empty list is still told while nobody looks", async () => {
  const { host, guest, first } = await lookAtOffer();
  guest.app.setNoticeText(() => ({ title: "", body: "" }));
  await guest.account.setNotifications(true);
  host.offers.end(first);
  await eventually(() => guest.market.useMarket().empty === "no offers", "the end");
  guest.setActive(false);
  publish(host, "Stůl", { to: "friends" });
  await eventually(() => guest.shown.length > 0, "the notification");
  expect(guest.shown).toEqual([{ type: "offers", count: 1 }]);
});
