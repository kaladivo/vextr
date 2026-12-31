import { expect } from "bun:test";
import { bringPhone, offer, start } from "./steps";
import { startWeb, type BrowserPerson } from "./web";

/** Nobody has these numbers. */
const [ANA, CYRIL, TAXI] = ["601000001", "601000004", "601000003"];

const web = await startWeb({ site: Bun.argv[2] });
let started = performance.now();
const step = (name: string) => {
  console.log(`${((performance.now() - started) / 1000).toFixed(1)} s  ${name}`);
  started = performance.now();
};

const press = ({ page }: BrowserPerson, name: string | RegExp) => page.getByRole("button", { name }).last().click();
const see = ({ page }: BrowserPerson, text: string | RegExp) => page.getByText(text).filter({ visible: true }).first().waitFor();
const visit = ({ page }: BrowserPerson, path: string) => page.goto(new URL(path, page.url()).href);

async function publish(person: BrowserPerson, title: string) {
  await person.act((model, value) => model.drafts.change("new", value), { ...offer, title });
  expect((await person.act((model) => model.drafts.publish("new"))).ok).toBe(true);
}

/** Cyril asks, Ana accepts and writes. */
async function talk(ana: BrowserPerson, cyril: BrowserPerson, offerId: string) {
  expect((await cyril.act((model, id) => model.market.request(id, "Ahoj, platí to ještě?"), offerId)).ok).toBe(true);
  const chat = await ana.until("the request", (model) => model.chats.useChats("").requests[0]?.id);
  await ana.act((model, id) => model.chats.accept(id), chat);
  await ana.act((model, id) => model.chats.sendText(id, "Jsi blázen", null), chat);
  await cyril.until("the message", (model, id) => model.chats.useMessages(id).some(({ content }) => content.type === "text"), chat);
  return chat;
}

const isLeft = (person: BrowserPerson, chat: string) =>
  person.until("the end of the chat", (model, id) => {
    const page = model.chats.useChat(id);
    return page.state === "ready" && page.chat.phase.type === "left";
  }, chat);

try {
  const [ana, cyril] = [await web.open("ana"), await web.open("cyril")];
  await start(ana);

  await visit(cyril, "/welcome");
  await press(cyril, "Začít");
  await see(cyril, "Než začneš");
  await visit(cyril, "/market");
  await see(cyril, "Než začneš");
  await press(cyril, "Souhlasím");
  await cyril.page.waitForURL("**/market");
  await Bun.sleep(1000);
  await cyril.load();
  await cyril.until("an account", (model) => model.session.useSession().state === "ready");
  step("the rules stand before the market until they are agreed to, then never again");

  const erik = await web.open("erik");
  await visit(erik, "/welcome");
  await press(erik, "Začít");
  await see(erik, "Než začneš");
  await erik.page.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data: { opened: { type: "ending", count: 1 } } })));
  await Bun.sleep(1000);
  await see(erik, "Než začneš");
  await press(erik, "Souhlasím");
  await erik.page.waitForURL("**/my-offers");
  await erik.page.close();
  step("a tapped notification waits for the rules, then opens its page");

  await ana.act((model) => model.invites.setMyName("Ana"));
  const link = await ana.until("a link", (model) => model.invites.newLink());
  const dana = await web.open("dana");
  await visit(dana, `/friend${new URL(link).hash}`);
  await see(dana, "Ana: přidat mezi kamarády?");
  await dana.page.getByRole("textbox").last().fill("Dana");
  await press(dana, "Přidat");
  await see(dana, "Než začneš");
  await press(dana, "Souhlasím");
  await ana.until("a friendship", (model) => model.people.usePeople().friends === 1);
  await dana.page.close();
  step("an invite asks for the rules and then goes on");

  await bringPhone(ana, ANA, `${TAXI}, Taxi`);
  await bringPhone(cyril, CYRIL, `${TAXI}, Taxi`);
  for (const title of ["Kolo", "Lampa", "Stan"]) await publish(ana, title);
  const offers = await cyril.until("three offers", (model) => {
    const rows = model.market.useMarket().rows.flatMap((row) => (row.type === "offer" ? [{ id: row.offer.id, title: row.offer.title }] : []));
    return rows.length === 3 && rows;
  });
  const idOf = (title: string) => offers.find((one) => one.title === title)?.id ?? "";
  step("three offers");

  // On a phone and from the market, so that the list gets shorter while the offer covers it.
  await cyril.page.setViewportSize({ width: 390, height: 844 });
  await visit(cyril, "/market");
  await cyril.page.getByText("Kolo", { exact: true }).filter({ visible: true }).click();
  await press(cyril, "Další možnosti");
  await cyril.page.getByRole("menuitem", { name: "Nahlásit nabídku" }).click();
  expect(await cyril.page.getByRole("button", { name: "Nahlásit", exact: true }).isDisabled()).toBe(true);
  await cyril.page.getByRole("radio", { name: "Ubližování dětem" }).click();
  await press(cyril, /^Nahlásit$/);
  await see(cyril, "zavolej nejdřív policii");
  await press(cyril, "Hotovo");
  await cyril.page.waitForURL("**/market");
  await see(cyril, "Lampa");
  expect(await cyril.page.getByText("Kolo", { exact: true }).filter({ visible: true }).count()).toBe(0);
  await cyril.page.setViewportSize({ width: 1280, height: 720 });
  step("a reported offer is gone");

  await cyril.load();
  const lamp = await talk(ana, cyril, idOf("Lampa"));
  await visit(cyril, `/offer/${idOf("Lampa")}`);
  await press(cyril, "Další možnosti");
  await cyril.page.getByRole("menuitem", { name: "Zablokovat autora" }).click();
  await press(cyril, /^Zablokovat$/);
  await isLeft(ana, lamp);
  step("the author of an offer is blocked, and her chat ended");

  await cyril.load();
  const tent = await talk(ana, cyril, idOf("Stan"));
  await visit(cyril, `/chat/${tent}`);
  await cyril.page.getByText("Jsi blázen").filter({ visible: true }).last().hover();
  await press(cyril, "Další možnosti");
  await cyril.page.getByRole("menuitem", { name: "Nahlásit" }).click();
  await cyril.page.getByRole("radio", { name: "Výhrůžky" }).click();
  await press(cyril, /^Nahlásit$/);
  await press(cyril, "Hotovo");
  await isLeft(ana, tent);
  step("a message is reported, and its chat ended");

  await visit(cyril, "/hidden");
  await see(cyril, /Kolo/);
  await see(cyril, "Skryto tebou");
  expect(await cyril.page.getByText("Nahlášeno tebou").count()).toBe(2);
  await press(cyril, /Znovu ukázat, Kolo/);
  await cyril.page.getByRole("button", { name: /Znovu ukázat, Kolo/ }).waitFor({ state: "detached" });
  // WebKit loses what is written at the moment when the page is left.
  await Bun.sleep(1000);
  await visit(cyril, "/people");
  await press(cyril, "Blokovaní lidé");
  await press(cyril, /Odblokovat, .*Lampa/);
  await cyril.page.getByRole("button", { name: /Odblokovat, .*Lampa/ }).waitFor({ state: "detached" });
  await Bun.sleep(1000);
  await visit(cyril, "/market");
  await see(cyril, "Kolo");
  await see(cyril, "Lampa");
  step("what was hidden is shown again, and what was blocked is unblocked");

  await visit(cyril, "/account/contact");
  await see(cyril, "info@vextr.app");
  await Bun.sleep(1000);
  await cyril.load();
  const recoveryKey = await cyril.until("the recovery key", (model) => model.account.useRecoveryKey());
  const second = await web.open("second");
  await visit(second, "/restore");
  await second.page.getByLabel("Obnovovací klíč").fill(recoveryKey);
  await second.page.getByLabel("Obnovovací klíč").press("Enter");
  await second.page.getByRole("button", { name: "Otevřít trh" }).click();
  await second.page.waitForURL("**/market");
  await visit(second, "/hidden");
  await see(second, /Stan/);
  await visit(second, "/blocked");
  await see(second, /Stan/);
  step("a second device knows the same and does not ask about the rules");

  for (const person of [ana, cyril, dana, second]) if (person.errors.length > 0) console.log(person.name, "errors:", person.errors);
  process.exitCode = 0;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await web.stop();
}
process.exit();
