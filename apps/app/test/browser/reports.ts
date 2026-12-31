import { expect } from "bun:test";
import { bringPhone, offer, start } from "./steps";
import { startWeb, type BrowserPerson } from "./web";

const TAXI = "601000003";

const web = await startWeb({ site: Bun.argv[2] });
let started = performance.now();
const step = (name: string) => {
  console.log(`${((performance.now() - started) / 1000).toFixed(1)} s  ${name}`);
  started = performance.now();
};

const press = ({ page }: BrowserPerson, name: string | RegExp) => page.getByRole("button", { name }).last().click();
const see = ({ page }: BrowserPerson, text: string | RegExp) => page.getByText(text).filter({ visible: true }).first().waitFor();
const visit = ({ page }: BrowserPerson, path: string) => page.goto(new URL(path, page.url()).href);
const bothOffers = (person: BrowserPerson) =>
  person.until("both offers", (model) => {
    const rows = model.market.useMarket().rows.flatMap((row) => (row.type === "offer" ? [row.offer] : []));
    return rows.length === 2 && rows.find(({ title }) => title === "Kolo")?.id;
  });

async function openReport(person: BrowserPerson, id: string) {
  await visit(person, `/offer/${id}`);
  await press(person, "Další možnosti");
  await person.page.getByRole("menuitem", { name: "Nahlásit nabídku" }).click();
}

/** Until a relay has it. */
async function report(person: BrowserPerson, id: string, reason: string) {
  const countWraps = () => web.relays.reduce((count, { stored }) => count + stored.size, 0);
  await openReport(person, id);
  await see(person, /Když ji nahlásí/);
  await person.page.getByRole("radio", { name: reason }).click();
  const before = countWraps();
  await press(person, /^Nahlásit$/);
  await press(person, "Hotovo");
  while (countWraps() === before) await Bun.sleep(50);
}

try {
  const [ana, dana, bara, cyril, dusan, eva] = [
    await web.open("ana"), await web.open("dana"), await web.open("bara"), await web.open("cyril"), await web.open("dusan"), await web.open("eva"),
  ];
  const everyone = [ana, dana, bara, cyril, dusan, eva];
  for (const [i, person] of everyone.entries()) {
    await start(person);
    await bringPhone(person, `60100001${i}`, `${TAXI}, Taxi`);
  }
  await ana.act((model) => model.invites.setMyName("Ana"));
  const link = await ana.until("a link", (model) => model.invites.newLink());
  await dana.act((model, value) => model.invites.addFriend(value, { nickname: "Ana", myName: "Dana" }), link);
  await ana.until("a friendship", (model) => model.people.usePeople().friends === 1);
  step("six people with confirmed numbers, two of them friends");

  for (const title of ["Kolo", "Lampa"]) {
    await ana.act((model, value) => model.drafts.change("new", value), { ...offer, title });
    expect((await ana.act((model) => model.drafts.publish("new"))).ok).toBe(true);
  }
  const [id = ""] = await Promise.all(everyone.slice(1).map(bothOffers));
  step("everybody sees both offers");

  await openReport(dana, id);
  await see(dana, /Přidal ji někdo/);
  await eva.page.setViewportSize({ width: 390, height: 844 });
  await openReport(eva, id);
  await see(eva, /Když ji nahlásí/);
  await visit(eva, "/market");
  await visit(dana, "/market");
  await report(bara, id, "Podvod");
  await report(cyril, id, "Zbraně");
  await Bun.sleep(3000);
  await see(eva, "Kolo");
  step("two reports hide nothing for others");

  await report(dusan, id, "Podvod");
  await eva.page.getByText("Kolo", { exact: true }).filter({ visible: true }).waitFor({ state: "detached" });
  await see(eva, "Lampa");
  await visit(eva, "/hidden");
  await see(eva, /Nahlásili 3\slidé: podvod/);
  await visit(eva, `/offer/${id}`);
  await see(eva, /Nahlásili 3\slidé: podvod/);
  step("the third one does");

  await see(dana, "Kolo");
  await dana.load();
  await bothOffers(dana);
  step("a friend of the author still sees it");

  await press(eva, "Znovu ukázat");
  await see(eva, "Napsat žádost");
  await Bun.sleep(1000);
  await visit(eva, "/market");
  await see(eva, "Kolo");
  step("whoever wants to see it again does");

  await visit(eva, "/account/safety");
  await see(eva, /Když nabídku nahlásí/);

  for (const person of everyone) if (person.errors.length > 0) console.log(person.name, "errors:", person.errors);
  process.exitCode = 0;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await web.stop();
}
process.exit();
