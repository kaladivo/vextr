import { afterAll, beforeAll, expect, test } from "bun:test";
import { newOffer, unixNow, type OfferDraft } from "@vextr/core";
import { createSettings } from "@/engine/settings";
import { createTables, loadTables, rowId } from "@/engine/storage/tables";
import { emptyDraft } from "@/model/drafts";
import { noFilters } from "@/model/filters";
import type { Payment } from "@/model/shared";
import { meet, publish, titles } from "./support/offers";
import { createPerson, eventually, lookAround, recoveryKeyOf, reopen } from "./support/person";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());

const BANK = "bank" as Payment;
const audience = { to: "friends", clubs: [] } as const;

test("offers, drafts and filters with a bank transfer open and can be saved again", async () => {
  const local = new Map();
  const ana = createPerson(servers.config, { local });
  await lookAround(ana);
  const database = ana.cloud.open(local);
  const tables = createTables(() => database);
  await loadTables(tables, database);
  const remoteBitcoin: OfferDraft = {
    type: "bitcoin",
    side: "sell",
    title: "",
    text: "",
    areas: [],
    remote: true,
    payments: [BANK],
    images: [],
    languages: ["cs"],
    relays: servers.relays.map(({ url }) => url),
    terms: { currency: "CZK", min: "1000", max: "5000", premium: 0, networks: ["lightning"] },
  };
  const offer = newOffer(remoteBitcoin, unixNow());
  tables.offer.put(rowId(offer.id, "1"), { offerId: offer.id, offer, audience });
  tables._draft.put(rowId("new"), { draft: { ...emptyDraft("CZK", "cs"), type: "item", side: "sell", title: "Kolo", remote: true, payments: [BANK], audience } });
  createSettings(tables).local.set("filters", { ...noFilters("CZK"), payments: [BANK] });

  const again = await reopen(ana, servers.config, { local });
  expect(again.market.useFilters().payments).toEqual([]);
  expect(again.market.useMarket().rows).toMatchObject([{ offer: { id: offer.id, payments: ["lightning", "other"] } }]);
  expect(again.drafts.useDraft("new")?.draft).toMatchObject({ title: "Kolo", remote: true, payments: ["other"] });
  again.drafts.change("new", { type: "bitcoin" });
  expect(again.drafts.useDraft("new")?.draft).toMatchObject({ inPerson: true, remote: false, payments: ["cash"] });
  again.drafts.change("new", { type: "item" });
  expect(again.drafts.useDraft("new")?.draft).toMatchObject({ inPerson: false, remote: true, payments: ["other"] });

  expect(again.drafts.useDraft(offer.id)?.problems).toEqual([{ step: "where", reason: "no area" }]);
  again.drafts.change(offer.id, { areas: [{ name: "Praha", cell: "u2fkb", distance: 10 }] });
  expect(again.drafts.publish(offer.id).ok).toBe(true);
  expect(again.offers.useMyOffers().active).toMatchObject([{ id: offer.id, remote: false, areas: [{ name: "Praha" }], payments: ["cash", "lightning"] }]);
});

test("a backup from before the recovery key does not count as a saved recovery key", async () => {
  const local = new Map();
  const ana = createPerson(servers.config, { local });
  await lookAround(ana);
  const database = ana.cloud.open(local);
  const tables = createTables(() => database);
  await loadTables(tables, database);
  tables.setting.put(rowId("isBackedUp"), { key: "isBackedUp", value: true });

  const again = await reopen(ana, servers.config, { local });
  expect(again.account.useBackedUp()).toBe(false);
  expect(again.account.useRecoveryKey()).toBe(recoveryKeyOf(ana));
});

test("somebody who turned messages off hears nothing about trades and reveals after an update", async () => {
  const local = new Map();
  const ana = createPerson(servers.config, { local });
  await lookAround(ana);
  const tables = createTables(() => ana.cloud.open(local));
  createSettings(tables).local.set("notifications", { isOn: true, types: { friends: true, requests: true, messages: false, offers: true } });
  const again = await reopen(ana, servers.config, { local });
  expect(again.account.useNotifications().types).toEqual({ friends: true, requests: true, messages: false, trades: false, reveals: false, offers: true, ending: true });
});

test("an update reads the offers again that the old version refused", async () => {
  const local = new Map();
  const [ana, ben] = [createPerson(servers.config), createPerson(servers.config, { local, overrides: { sleepsInBackground: true } })];
  await Promise.all([ana, ben].map(lookAround));
  await meet(ana, ben);
  publish(ana, "Kolo", { to: "friends" });
  await eventually(() => titles(ben).includes("Kolo"), "the offer");
  await Bun.sleep(500);
  ben.setActive(false);

  // It counted them as read and kept nothing of them.
  local.get("_version")?.clear();
  const again = await reopen(ben, servers.config, { local });
  await Bun.sleep(1000);
  expect(titles(again)).toEqual([]);
  again.setActive(false);
  local.get("_value")?.delete(rowId("readsLongOffers"));
  const updated = await reopen(ben, servers.config, { local });
  await eventually(() => titles(updated).includes("Kolo"), "the offer again");
});
