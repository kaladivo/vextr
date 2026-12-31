import { expect } from "bun:test";
import { cp, rename } from "node:fs/promises";
import { join } from "node:path";
import { start } from "./steps";
import { addServiceWorker, startWeb, type BrowserPerson } from "./web";

/** Longer than `newVersion.ts` waits for a quiet moment. */
const QUIET = "06:00";

/** The worst that could be deployed. */
const BROKEN = `
  addEventListener("install", () => skipWaiting());
  addEventListener("fetch", (event) => event.respondWith(new Response("Broken")));
`;

const web = await startWeb({ site: Bun.argv[2] });

/** Another export with one script changed, as after a small fix. */
async function release(name: string, state: "on" | "off" = "on"): Promise<string> {
  const site = `${web.pages}-${name}`;
  await cp(web.pages, site, { recursive: true });
  const pageFile = Bun.file(join(site, "index.html"));
  const page = await pageFile.text();
  const [entry = ""] = /_expo\/static\/js\/web\/index-\w+\.js/.exec(page) ?? [];
  const changed = entry.replace(".js", `${name}.js`);
  await rename(join(site, entry), join(site, changed));
  await pageFile.write(page.replace(entry, changed).replace(/<meta name="version"[^>]*>/, ""));
  await addServiceWorker(site, state);
  return site;
}

/** The end of the name of the script that runs. Empty for the first one. */
const running = ({ page }: BrowserPerson) =>
  page.evaluate(() => document.querySelector<HTMLScriptElement>('script[src*="/index-"]')?.src.replace(/^.*index-\w{32}|\.js$/g, ""));

async function eventually(isSo: () => Promise<boolean>, what: string) {
  const deadline = Date.now() + 10_000;
  while (!(await isSo())) {
    if (Date.now() > deadline) throw new Error(`Never saw: ${what}`);
    await Bun.sleep(50);
  }
}

/** The worker of this export is in charge, with everything it keeps. */
async function isKept({ page }: BrowserPerson, site: string) {
  const [, version = ""] = /<meta name="version" content="(\w+)"/.exec(await Bun.file(join(site, "index.html")).text()) ?? [];
  await eventually(
    () =>
      page.evaluate(async (expected) => {
        const registration = await navigator.serviceWorker.getRegistration();
        return registration?.active?.state === "activated" && (await caches.keys()).at(-1) === expected && !registration.installing;
      }, version),
    `the version of ${site}`,
  );
}

const visit = async (person: BrowserPerson, path = "/dev-engine") => {
  await person.page.goto("about:blank");
  await person.page.goto(person.host.origin + path);
};

const hasAccount = async (person: BrowserPerson) => {
  await person.page.waitForFunction(() => "vextr" in globalThis);
  await person.until("the account", (model) => model.session.useSession().state === "ready");
};

/** What a browser does by itself when a page opens or comes back. */
const lookForVersion = ({ page }: BrowserPerson) =>
  page.evaluate(async () => {
    await (await navigator.serviceWorker.getRegistration())?.update();
  });

try {
  const [one, incomplete, three, broken, off] = await Promise.all([
    release("one"),
    release("incomplete"),
    release("three"),
    release("broken"),
    release("off", "off"),
  ]);
  const worker = Bun.file(join(incomplete, "sw.js"));
  await worker.write((await worker.text()).replace("FILES=[", 'FILES=["/assets/missing.png",'));
  await Bun.write(join(broken, "sw.js"), BROKEN);

  const ana = await web.open("ana");
  await start(ana);
  await isKept(ana, web.pages);
  await visit(ana);
  await hasAccount(ana);
  const files = await ana.page.evaluate(async () => {
    const [name = ""] = await caches.keys();
    return (await (await caches.open(name)).keys()).map(({ url }) => new URL(url).pathname);
  });
  expect(files.filter((path) => path !== "/" && !/^\/(_expo\/static|assets)\//.test(path))).toEqual([]);
  console.log(`the first version is kept: ${files.length} files, nothing else`);

  await ana.host.goDown();
  await visit(ana, "/account/recovery-key");
  await ana.page.getByText(/^vextr1/).waitFor();
  expect(await running(ana)).toBe("");
  console.log("opens without a network, at any address, with the account");

  ana.host.goUp();
  ana.host.takeAsked();
  await visit(ana);
  await hasAccount(ana);
  expect(ana.host.takeAsked().filter((path) => /^\/(_expo|assets)\//.test(path) && !path.includes("/dev-"))).toEqual([]);
  console.log("a second start asks only for the page");

  await ana.page.clock.install();
  await visit(ana, "/my-offers");
  const search = ana.page.getByRole("searchbox");
  await search.fill("Kolo");
  ana.host.deploy(one);
  await lookForVersion(ana);
  await isKept(ana, one);
  await ana.page.clock.fastForward(QUIET);
  await ana.page.waitForTimeout(1000);
  expect(await running(ana)).toBe("");
  await expect(search.inputValue()).resolves.toBe("Kolo");
  console.log("an open page with something typed stays as it is");

  await search.fill("");
  await ana.page.waitForTimeout(1000);
  expect(await running(ana)).toBe("");
  await ana.page.clock.fastForward(QUIET);
  await ana.page.waitForFunction(() => document.querySelector('script[src*="one.js"]') !== null);
  await ana.page.waitForURL("**/my-offers");
  await visit(ana);
  await hasAccount(ana);
  console.log("a quiet page starts the new version by itself, at the same address and with the account");

  ana.host.deploy(incomplete);
  await visit(ana, "/my-offers");
  expect(await running(ana)).toBe("incomplete");
  await search.waitFor();
  await ana.page.evaluate(() => document.body.setAttribute("data-stays", ""));
  await lookForVersion(ana).catch(() => {});
  await ana.page.clock.fastForward(QUIET);
  await ana.page.waitForTimeout(1000);
  expect(await ana.page.locator("body[data-stays]").count()).toBe(1);
  await isKept(ana, one);
  console.log("a version that cannot be kept opens from the network, and does not load itself again and again");

  await visit(ana);
  await ana.page.goto("about:blank");
  ana.host.deploy(three);
  await ana.page.goBack();
  expect(await running(ana)).toBe("three");
  await hasAccount(ana);
  await isKept(ana, three);
  await ana.host.goDown();
  await visit(ana);
  expect(await running(ana)).toBe("three");
  await hasAccount(ana);
  ana.host.goUp();
  console.log("after a deployment while the app was closed a step back in the history is new, and so is the start without a network");

  await ana.page.goto(`${ana.host.origin}/account/privacy`);
  await ana.page.getByRole("heading").first().waitFor();
  const second = await ana.page.context().newPage();
  await second.goto(`${ana.host.origin}/market`);
  await second.getByRole("button", { name: "Použít tady" }).click();
  await second.waitForURL("**/market");
  await ana.page.getByRole("button", { name: "Použít tady" }).click();
  await ana.page.waitForURL("**/account/privacy");
  console.log("a second tab takes the app only when it is asked, and the first one comes back to its page");

  await second.getByRole("button", { name: "Použít tady" }).click();
  const useHere = ana.page.getByRole("button", { name: "Použít tady" });
  await useHere.waitFor();
  // What the service worker sends after a tap on a notification.
  await ana.page.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data: { opened: { type: "something new" } } })));
  await useHere.click();
  await ana.page.waitForURL("**/chats");
  await ana.page.waitForTimeout(500);
  expect(new URL(ana.page.url()).pathname).toBe("/chats");
  console.log("a tab that takes the app back after a tap on a notification opens the page of the notification");
  await second.close();

  ana.host.deploy(broken);
  await visit(ana);
  await eventually(async () => {
    // A browser looks for another worker a moment after a page has opened.
    await ana.page.waitForTimeout(1500);
    await visit(ana);
    return (await ana.page.textContent("body")) === "Broken";
  }, "a worker that breaks every page");
  ana.host.deploy(off);
  await visit(ana);
  await eventually(
    () => ana.page.evaluate(async () => (await caches.keys()).length === 0 && !(await navigator.serviceWorker.getRegistration())),
    "nothing left of the service worker",
  );
  await visit(ana);
  await hasAccount(ana);
  expect(await running(ana)).toBe("off");
  console.log("a worker that breaks every page is switched off, nothing of it stays, and the account does");
  ana.host.deploy(three);
  await visit(ana);
  await eventually(() => ana.page.evaluate(async () => (await caches.keys()).length === 1), "the service worker again");
  // WebKit shows it only to the next page.
  await visit(ana);
  await isKept(ana, three);
  await hasAccount(ana);
  console.log("and the service worker can come back");

  process.exitCode = 0;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await web.stop();
}
process.exit();
