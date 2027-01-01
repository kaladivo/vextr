import { expect } from "bun:test";
import { createECDH } from "node:crypto";
import type { CDPSession } from "playwright-core";
import { fetchVapidKey } from "@vextr/service-client";
import { DISTRIBUTOR } from "../support/push";
import { bringPhone, logOut, offer, start } from "./steps";
import { startWeb, type BrowserPerson } from "./web";

/** Nobody has these numbers. */
const [ANA, BEN] = ["601000001", "601000002"];
const TEXT = "V aplikaci Vextr je něco nového";
const SWITCH = /^I když je Vextr zavřený/;

/** The small Chromium that tests use otherwise never allows notifications. */
const web = await startWeb({ site: Bun.argv[2], channel: "chromium" });

/** Chrome waits so long and more before it asks Google again. */
const SLOW = 20_000;

/** A browser of a test has no push server of its own, so it gets an address at ours: none at first, then a late one. */
async function givePushAddress({ page }: BrowserPerson) {
  const phone = web.pushServer.createPhone();
  phone.use(DISTRIBUTOR);
  phone.register(["browser"]);
  await Bun.sleep(50);
  const { url = "" } = phone.addresses()["browser"] ?? {};
  const keys = { p256dh: createECDH("prime256v1").generateKeys("base64url"), auth: Buffer.alloc(16, 1).toString("base64url") };
  await page.context().addInitScript(
    ({ endpoint, keys: own, origin, slow }) => {
      if (location.origin !== origin) return;
      const read = () => {
        const key = localStorage.getItem("test.key");
        if (!key) return null;
        return {
          options: { applicationServerKey: Uint8Array.fromBase64(key, { alphabet: "base64url" }).buffer },
          toJSON: () => ({ endpoint, keys: own }),
          unsubscribe: async () => localStorage.removeItem("test.key"),
        };
      };
      Object.assign(PushManager.prototype, {
        getSubscription: async () => read(),
        subscribe: async ({ applicationServerKey }: { applicationServerKey: string }) => {
          const before = localStorage.getItem("test.key");
          if (before && before !== applicationServerKey) throw new DOMException("Another key", "InvalidStateError");
          const asked = Number(localStorage.getItem("test.asked"));
          localStorage.setItem("test.asked", `${asked + 1}`);
          if (asked === 0) throw new DOMException("Registration failed", "AbortError");
          if (asked === 1) await new Promise((resolve) => setTimeout(resolve, slow));
          localStorage.setItem("test.key", applicationServerKey);
          return read();
        },
      });
    },
    { endpoint: url, keys, origin: new URL(page.url()).origin, slow: SLOW },
  );
  return { url, key: () => page.evaluate(() => localStorage.getItem("test.key")) };
}

/** Does what the push server of a browser would do with our letter. */
async function connect(session: CDPSession, origin: string) {
  const found = Promise.withResolvers<string>();
  session.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
    const own = registrations.find(({ scopeURL }) => scopeURL.startsWith(origin));
    if (own) found.resolve(own.registrationId);
  });
  await session.send("ServiceWorker.enable");
  const registrationId = await found.promise;
  return async () => {
    await session.send("ServiceWorker.deliverPushMessage", { origin, registrationId, data: TEXT });
    await Bun.sleep(500);
  };
}

const notices = ({ page }: BrowserPerson) =>
  page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return (await registration.getNotifications()).map(({ title }) => title);
  });
const eventually = async (isSo: () => Promise<boolean>, what: string) => {
  const deadline = Date.now() + 15_000;
  while (!(await isSo())) {
    if (Date.now() > deadline) throw new Error(`Never saw: ${what}`);
    await Bun.sleep(100);
  }
};

try {
  const [ana, ben] = await Promise.all([web.open("ana"), web.open("ben")]);
  const { url, key } = await givePushAddress(ana);
  await ana.load();
  await Promise.all([ana, ben].map(start));
  await Promise.all([bringPhone(ana, ANA, `${BEN}, Ben`), bringPhone(ben, BEN, `${ANA}, Ana`)]);
  await ana.act((model, value) => model.drafts.change("new", value), offer);
  await ana.act((model) => model.drafts.publish("new"));
  const row = await ben.until("the offer", (model) => {
    const first = model.market.useMarket().rows[0];
    return first?.type === "offer" && first.offer;
  });

  await ana.page.context().grantPermissions(["notifications"], { origin: ana.host.origin });
  await ana.page.goto(`${ana.host.origin}/account/notifications`);
  const closed = ana.page.getByRole("switch", { name: SWITCH });
  await closed.waitFor();
  expect(await closed.isDisabled()).toBe(true);
  await ana.page.getByRole("switch", { name: "Povolit oznámení" }).click();
  await ana.page.waitForTimeout(1000);
  expect(await key()).toBeNull();
  await closed.click();
  const failed = ana.page.getByText("Nepodařilo se to zapnout");
  await failed.waitFor({ timeout: 5000 });
  await closed.click();
  await ana.page.getByRole("switch", { name: SWITCH, checked: true, disabled: false }).waitFor({ timeout: SLOW + 10_000 });
  expect(await failed.isVisible()).toBe(false);
  expect(await key()).toBe(await fetchVapidKey(web.config.pushService));
  if (process.env.SHOT) await ana.page.screenshot({ path: process.env.SHOT });
  console.log("the browser subscribes after a tap on the switch, and not before");

  await ana.page.waitForTimeout(1000);
  await ana.load();
  await ana.until("the account", (model) => model.session.useSession().state === "ready");
  await ana.page.waitForTimeout(1000);
  const other = await ana.page.context().newPage();
  await other.goto("about:blank");
  await other.bringToFront();
  await ana.page.close();
  const asked = await ben.act((model, id) => model.market.request(id, "Ahoj"), row.id);
  expect(asked.ok).toBe(true);
  await eventually(async () => web.pushServer.posted.includes(url), "a push for the request");
  console.log("a request reaches the push address of a closed page");

  await other.goto(`${ana.host.origin}/account`);
  const again: BrowserPerson = { ...ana, page: other };
  const deliver = await connect(await other.context().newCDPSession(other), ana.host.origin);
  await deliver();
  expect(await notices(again)).toEqual([]);
  console.log("no notice while the app is visible");

  await other.goto("about:blank");
  await deliver();
  // Any page of this origin may ask, and this one is not the app.
  await other.goto(`${ana.host.origin}/manifest.webmanifest`);
  expect(await notices(again)).toEqual([TEXT]);
  await other.goto(`${ana.host.origin}/account/notifications`);
  await other.getByRole("switch", { name: SWITCH, checked: true }).waitFor();
  await eventually(async () => (await notices(again)).length === 0, "the notice gone");
  console.log("a general notice while the app is closed, until it opens");

  await other.getByRole("switch", { name: SWITCH }).click();
  await eventually(async () => (await other.evaluate(() => localStorage.getItem("test.key"))) === null, "no push address");
  await other.waitForTimeout(1000);
  const before = web.pushServer.posted.length;
  await ben.act((model, id) => model.chats.cancelRequest(id), asked.ok ? asked.value : "");
  await other.waitForTimeout(2000);
  expect(web.pushServer.posted.length).toBe(before);
  console.log("after the switch is off nothing comes");

  await other.getByRole("switch", { name: SWITCH }).click();
  await other.getByRole("switch", { name: SWITCH, checked: true, disabled: false }).waitFor();
  await other.waitForTimeout(1000);
  const askedAgain = await ben.act((model, id) => model.market.request(id, "Ahoj znovu"), row.id);
  await eventually(async () => web.pushServer.posted.length > before, "a push after the switch is on again");
  await other.goto(`${ana.host.origin}/account/recovery-key`);
  await other.getByRole("button", { name: "Mám uloženo" }).click();
  await other.waitForURL("**/account");
  // A push that waits for its turn still comes before the count.
  await other.waitForTimeout(2000);
  expect(await logOut(again)).toBeNull();
  expect(await other.evaluate(() => localStorage.getItem("test.key"))).toBeNull();
  const atTheEnd = web.pushServer.posted.length;
  await ben.act((model, id) => model.chats.cancelRequest(id), askedAgain.ok ? askedAgain.value : "");
  await other.waitForTimeout(2000);
  expect(web.pushServer.posted.length).toBe(atTheEnd);
  console.log("after logging out the browser has no push address and nothing comes");
  process.exitCode = 0;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await web.stop();
}
process.exit();
