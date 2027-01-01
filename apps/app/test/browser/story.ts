import { expect } from "bun:test";
import { bringPhone, offer, start } from "./steps";
import { startWeb, type BrowserPerson } from "./web";

/** Nobody has these numbers. */
const [ANA, BEN, CLUELESS, CYRIL] = ["601000001", "601000002", "601000003", "601000004"];

const web = await startWeb({ site: Bun.argv[2] });
let started = performance.now();
const step = (name: string) => {
  console.log(`${((performance.now() - started) / 1000).toFixed(1)} s  ${name}`);
  started = performance.now();
};

/** The same picture as a camera makes: with its place inside. */
async function takePicture({ page }: BrowserPerson) {
  return page.evaluate(async () => {
    const canvas = new OffscreenCanvas(3000, 2000);
    const context = canvas.getContext("2d");
    const colours = context?.createLinearGradient(0, 0, 3000, 2000);
    colours?.addColorStop(0, "teal");
    colours?.addColorStop(1, "orange");
    if (context && colours) context.fillStyle = colours;
    context?.fillRect(0, 0, 3000, 2000);
    const jpeg = new Uint8Array(await (await canvas.convertToBlob({ type: "image/jpeg" })).arrayBuffer());
    const secret = new TextEncoder().encode("Exif\0\0GPS 50.0755 14.4378");
    const exif = new Uint8Array([0xff, 0xe1, 0, secret.length + 2, ...secret]);
    const blob = new Blob([jpeg.slice(0, 2), exif, jpeg.slice(2)], { type: "image/jpeg" });
    return { uri: URL.createObjectURL(blob), width: 3000, height: 2000 };
  });
}

/** The page with the recovery key, as somebody uses it. Gives what a password manager can read. */
async function saveRecoveryKey({ page }: BrowserPerson, recoveryKey: string) {
  await page.goto(new URL("/account/recovery-key", page.url()).href);
  const press = (name: string) => page.getByRole("button", { name }).click();
  await page.getByText(recoveryKey, { exact: true }).waitFor();
  await press("Kopírovat");
  await page.getByRole("button", { name: "Zkopírováno" }).waitFor();
  const entry = page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        document.addEventListener("submit", ({ target }) => {
          if (target instanceof HTMLFormElement) resolve([...new FormData(target).values()].map(String));
        });
      }),
  );
  await press("Uložit do správce hesel");
  const asked = { entry: await entry, path: new URL(page.url()).pathname, forms: await page.locator("form").count() };
  await press("Mám uloženo");
  await page.waitForURL("**/account");
  return asked;
}

/** Whoever resumes an offer that goes to nobody is asked who gets it, and saving the answer resumes it. */
async function resumeForFriends({ page }: BrowserPerson, id: string) {
  await page.goto(new URL(`/my-offer/${id}`, page.url()).href);
  const resume = page.getByRole("button", { name: "Obnovit", exact: true });
  await resume.click();
  await page.getByRole("radio", { name: /^Kamarádi,/ }).click();
  await resume.click();
  await page.getByRole("button", { name: "Pozastavit", exact: true }).waitFor();
}

/** On a phone the chat hides the list it was opened from. Gives the colour of the list, and the one of the page. */
async function goDarkInChat({ page }: BrowserPerson) {
  const size = page.viewportSize();
  await page.emulateMedia({ colorScheme: "light" });
  await page.locator('a[href="/chats"]').click();
  await page.setViewportSize({ width: 390, height: 844 });
  const chat = page.locator('a[href^="/chat/"]');
  await chat.click();
  await page.getByPlaceholder("Napiš zprávu").waitFor();
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction(() => getComputedStyle(document.body).color === "rgb(247, 247, 244)");
  await page.goBack();
  const name = chat.getByText("Cyril", { exact: true });
  const colours = await name.evaluate((element) => [element, document.body].map((each) => getComputedStyle(each).color));
  await page.emulateMedia({ colorScheme: null });
  if (size) await page.setViewportSize(size);
  return colours;
}

/** A wrong one first, then the right one as somebody may have written it down. */
async function typeRecoveryKey({ page }: BrowserPerson, recoveryKey: string) {
  await page.goto(new URL("/restore", page.url()).href);
  const field = page.getByLabel("Obnovovací klíč");
  await field.fill(recoveryKey.slice(0, -1));
  await field.press("Enter");
  await page.getByRole("alert").waitFor();
  await field.fill(` ${recoveryKey.toUpperCase()} `);
  await field.press("Enter");
  await page.waitForURL("**/restore/progress");
}

/** Gives what is left of the account in this browser. */
async function logOut({ page }: BrowserPerson) {
  await page.goto(new URL("/account/log-out", page.url()).href);
  await page.getByRole("button", { name: "Odhlásit se" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Odhlásit se" }).click();
  await page.waitForURL("**/welcome", { timeout: 60_000 });
  return page.evaluate(() => localStorage.getItem("vextr.root"));
}

/** The page for people without the app, opened in the browser of somebody else. Gives what is left of the key. */
async function eraseAccount({ page }: BrowserPerson, recoveryKey: string) {
  const address = new URL("/delete-account", page.url()).href;
  // WebKit sometimes goes back to the page that was open.
  await page.goto("about:blank");
  await page.goto(address);
  const field = page.getByLabel("Obnovovací klíč");
  await field.fill(recoveryKey);
  await page.getByRole("button", { name: "Smazat účet" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Smazat účet" }).click();
  await page.getByText("Účet je smazaný").waitFor({ timeout: 60_000 });
  return page.evaluate(async (key) => {
    const names = (await indexedDB.databases()).map(({ name }) => name);
    const kept = [location.href, document.body.innerHTML, JSON.stringify([localStorage, sessionStorage, history.state, names])];
    return { fields: document.querySelectorAll("input").length, isKept: kept.some((text) => text.includes(key)), root: localStorage.getItem("vextr.root") };
  }, recoveryKey);
}

try {
  const [ana, ben, cyril] = await Promise.all([web.open("ana"), web.open("ben"), web.open("cyril")]);
  step("three browsers opened");
  await Promise.all([ana, ben, cyril].map(start));
  await Promise.all([
    bringPhone(ana, ANA, `${BEN}, Ben\n${CLUELESS}, Taxi`),
    bringPhone(ben, BEN, `${ANA}, Ana`),
    bringPhone(cyril, CYRIL, `${CLUELESS}, Taxi`),
  ]);
  await Promise.all([ana, ben].map((person) => person.until("a friendship", (model) => model.people.usePeople().friends === 1)));
  step("verified, contacts looked up, Ana and Ben are friends");

  const picture = await takePicture(ana);
  await ana.act((model, value) => model.drafts.addPhotos("new", [value]), picture);
  await ana.act((model, value) => model.drafts.change("new", value), offer);
  const published = await ana.act((model) => model.drafts.publish("new"));
  expect(published.ok).toBe(true);
  const seen = await cyril.until("the offer", (model) => {
    const row = model.market.useMarket().rows[0];
    return row?.type === "offer" && row.offer;
  });
  expect(seen).toMatchObject({ title: "Kolo", connections: [{ via: "contact", person: { name: "Taxi" } }] });
  const photo = await cyril.until(
    "the photo",
    (model, value) => {
      const loaded = model.photos.usePhoto(value);
      return loaded.state === "ready" && loaded;
    },
    seen.photo,
  );
  const shown = await cyril.page.evaluate(async (uri) => {
    const blob = await (await fetch(uri)).blob();
    const { width, height } = await createImageBitmap(blob);
    return { width, height, size: blob.size, hasPlace: (await blob.text()).includes("GPS") };
  }, photo.state === "ready" ? photo.uri : "");
  expect(shown).toMatchObject({ hasPlace: false });
  expect(shown.width).toBeLessThan(3000);
  step(`a friend of a friend sees the offer and its photo (${shown.width}×${shown.height}, ${Math.round(shown.size / 1000)} kB, no metadata)`);

  const asked = await cyril.act((model, id) => model.market.request(id, "Ahoj, je kolo ještě volné?"), seen.id);
  expect(asked.ok).toBe(true);
  const chat = await ana.until("the request", (model) => model.chats.useChats("").requests[0]?.id);
  await ana.act((model, id) => model.chats.accept(id), chat);
  await cyril.until("an open chat", (model, id) => {
    const page = model.chats.useChat(id);
    return page.state === "ready" && page.chat.phase.type === "open";
  }, chat);
  await cyril.act((model, id) => model.chats.sendText(id, "Kdy se potkáme?", null), chat);
  await ana.until("the message", (model, id) => model.chats.useMessages(id).some(({ content }) => content.type === "text"), chat);
  step("request accepted, message in the chat");

  await cyril.act((model, id) => {
    model.chats.propose(id, { price: { amount: "3 400", currency: "CZK" }, sats: null, rate: null, place: "Nádraží", time: 2_000_000_000, payments: ["cash"] });
  }, chat);
  const trade = await ana.until("a proposal", (model, id) => {
    const page = model.chats.useChat(id);
    return page.state === "ready" && page.chat.trade.state === "proposed" && page.chat.trade.id;
  }, chat);
  await ana.act((model, value) => model.chats.agree(value.chat, value.trade), { chat, trade });
  await cyril.until("an agreement", (model, id) => {
    const page = model.chats.useChat(id);
    return page.state === "ready" && page.chat.trade.state === "agreed";
  }, chat);
  step("trade agreed");

  const club = await ben.act((model) => model.clubs.create("Kolaři"));
  await ben.act((model, value) => model.drafts.change("new", value), { ...offer, title: "Helma", audience: { to: null, clubs: [club.ok ? club.value : ""] } });
  const helmet = await ben.act((model) => model.drafts.publish("new"));
  if (!club.ok || !helmet.ok) throw new Error("no offer for the club");
  await ben.act((model, id) => model.clubs.leave(id), club.value);
  // A browser loses what was written in the last moment before a page closes.
  await Bun.sleep(1000);
  await resumeForFriends(ben, helmet.value);
  await ana.until("the offer for friends", (model) => model.market.useMarket().rows.length === 2);
  await ben.load();
  await ben.until("his offer after a reload", (model, id) => model.offers.useMyOffer(id).state === "ready", helmet.value);
  await ben.act((model, id) => model.offers.end(id), helmet.value);
  await ana.until("only her own offer", (model) => model.market.useMarket().rows.length === 1);
  step("Ben left the club that his offer was for, and resumed it for his friends");

  await Promise.all([ana.act((model) => model.account.setName("Ana")), cyril.act((model) => model.account.setName("Cyril"))]);
  await Promise.all([ana, cyril].map(async (person) => person.act((model, value) => model.account.setPhoto(value), await takePicture(person))));
  // Late, so that nothing else draws the component again when the photo is there.
  await ana.page.context().route("**/*.bin", async (route) => {
    await Bun.sleep(2000);
    await route.continue();
  });
  const faces = [ana, cyril].map((person) =>
    person.until("a face", (model, id) => {
      const page = model.chats.useChat(id);
      const face = (page.state === "ready" && page.chat.reveal.theirs?.photo) || null;
      return model.photos.usePhoto(face).state === "ready";
    }, chat),
  );
  await ana.act((model, id) => model.reveal.ask(id, ["name", "photo", "phone"]), chat);
  const question = await cyril.until("a question", (model, id) => {
    const page = model.chats.useChat(id);
    const found = page.state === "ready" && page.chat.reveal.question;
    return found && found.state === "they asked" && found.id;
  }, chat);
  await cyril.act((model, value) => model.reveal.accept(value.chat, value.question), { chat, question });
  const known = await Promise.all(
    [ana, cyril].map((person) =>
      person.until("a verified name", (model, id) => {
        const page = model.chats.useChat(id);
        const theirs = page.state === "ready" && page.chat.reveal.theirs;
        return theirs && theirs.phone?.verified && theirs.name;
      }, chat),
    ),
  );
  expect(known).toEqual(["Cyril", "Ana"]);
  await Promise.all(faces);
  await ana.page.context().unrouteAll();
  step("both know each other and see each other's photo, numbers verified");

  const messages = await ana.until("messages", (model, id) => model.chats.useMessages(id), chat);
  await ana.load();
  await ana.until("the account after a reload", (model) => model.session.useSession().state === "ready");
  await ana.until("the chat after a reload", (model, value) => model.chats.useMessages(value.chat).length >= value.count, { chat, count: messages.length });
  step("Ana reloaded the page, everything is there");

  const recoveryKey = await ana.until("the recovery key", (model) => model.account.useRecoveryKey());
  expect(await saveRecoveryKey(ana, recoveryKey)).toEqual({
    entry: [expect.stringMatching(/^Vextr [0-9A-F]{4}$/), recoveryKey],
    path: "/account/recovery-key",
    forms: 0,
  });
  const [name, ink] = await goDarkInChat(ana);
  expect(name).toBe(ink);
  step("the system went dark while Ana had a chat open, and so did the list behind it");
  // WebKit loses what was written in the last moment before a page closes.
  await Bun.sleep(1000);
  await ana.load();
  await ana.until("the saved recovery key", (model) => model.account.useBackedUp());
  step("Ana copied her recovery key, asked the browser to save it and said that she has it");

  const second = await web.open("second");
  await second.until("no account", (model) => model.session.useSession().state === "none");
  await typeRecoveryKey(second, recoveryKey);
  for (const found of ["1 kamarád", "1 nabídka", "1 chat"]) await second.page.getByText(found, { exact: true }).waitFor({ timeout: 30_000 });
  await second.page.getByRole("button", { name: "Otevřít trh" }).click();
  await second.page.waitForURL("**/market");
  // WebKit loses what was written in the last moment before a page closes.
  await Bun.sleep(1000);
  await second.load();
  await second.until("the account", (model) => model.session.useSession().state === "ready");
  await second.until("the messages", (model, value) => model.chats.useMessages(value.chat).length >= value.count, { chat, count: messages.length });
  await ben.until("still one offer", (model) => model.market.useMarket().rows.length === 1);
  await second.act((model, id) => model.chats.sendText(id, "Píšu z notebooku", null), chat);
  for (const person of [ana, cyril])
    await person.until("the message of the second device", (model, id) => model.chats.useMessages(id).some(({ content }) => content.type === "text" && content.text === "Píšu z notebooku"), chat);
  step("a second device was restored from the recovery key and both devices work");

  expect(await logOut(second)).toBeNull();
  await second.load();
  await second.until("no account", (model) => model.session.useSession().state === "none");
  await ana.act((model, id) => model.chats.sendText(id, "Píšu z telefonu", null), chat);
  await cyril.until("the message of the first device", (model, id) => model.chats.useMessages(id).some(({ content }) => content.type === "text" && content.text === "Píšu z telefonu"), chat);
  await ben.until("still one offer", (model) => model.market.useMarket().rows.length === 1);
  step("the second device logged out, and nothing changed for anybody else");

  await Promise.all([ana, second].map(({ page }) => page.close()));
  const cyrilsRoot = await cyril.page.evaluate(() => localStorage.getItem("vextr.root"));
  expect(await eraseAccount(cyril, recoveryKey)).toEqual({ fields: 0, isKept: false, root: cyrilsRoot });
  await ben.until("the end of the offer", (model) => model.market.useMarket().rows.length === 0);
  await cyril.load();
  await cyril.until("his own account", (model) => model.account.useMe().name === "Cyril");
  step("Ana's account was deleted with nothing but its recovery key, in a browser with another account");

  for (const person of [ana, ben, cyril, second]) if (person.errors.length > 0) console.log(person.name, "errors:", person.errors);
  process.exitCode = 0;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await web.stop();
}
process.exit();
