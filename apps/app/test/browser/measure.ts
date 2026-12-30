import { parseArgs } from "node:util";
import type { NostrEvent } from "@vextr/core";
import { bringPhone as bringPhoneHere, createPerson, lookAround } from "../support/person";
import { contactCircles, strangersOffers } from "../support/strangers";
import { bringPhone, offer, start } from "./steps";
import { startWeb, type BrowserPerson } from "./web";

const CONTACTS = 500;
const OFFERS = 3000;
const LONG_TASK = 50;

const { site, paced } = parseArgs({ args: Bun.argv.slice(2), options: { site: { type: "string" }, paced: { type: "boolean" } } }).values;
/** `--paced` waits between events like the real app does. It needs a site of its own. */
const web = await startWeb({ site, ...(paced && { eventInterval: 210 }) });
/** Nobody has these numbers. */
const contacts = Array.from({ length: CONTACTS }, (_, i) => `6012${String(i).padStart(5, "0")}, Kontakt ${i}`).join("\n");

/** Watches how long the page cannot answer the user. */
const watchTasks = ({ page }: BrowserPerson) =>
  page.evaluate(() => {
    const tasks: number[] = [];
    Object.assign(globalThis, { tasks });
    new PerformanceObserver((list) => tasks.push(...list.getEntries().map(({ duration }) => duration))).observe({ type: "longtask", buffered: true });
  });
const longTasks = async ({ page }: BrowserPerson) => {
  const tasks = await page.evaluate("tasks.splice(0)") as number[];
  const [total, longest] = [tasks.reduce((sum, task) => sum + task, 0), Math.max(0, ...tasks)];
  return `${tasks.length} tasks over ${LONG_TASK} ms, longest ${longest.toFixed(0)} ms, together ${(total / 1000).toFixed(1)} s`;
};

async function measure(what: string, person: BrowserPerson, run: () => Promise<unknown>) {
  const before = performance.now();
  await run();
  console.log(`${((performance.now() - before) / 1000).toFixed(1)} s  ${what}: ${await longTasks(person)}`);
}

const publish = async (person: BrowserPerson, title: string) => {
  await person.act((model, value) => {
    model.drafts.change("new", value);
    model.drafts.publish("new");
  }, { ...offer, title });
};
const isPosted = (person: BrowserPerson, title: string) =>
  person.until(`all messages of ${title}`, (model, value) => model.offers.useMyOffers().active.some((own) => own.title === value && own.publishing.state === "sent"), title, 180_000);

const wrapsByReader = (events: readonly NostrEvent[]) => {
  const counts = new Map<string, number>();
  for (const { kind, tags } of events) {
    const [, reader = ""] = tags.find(([name]) => name === "p") ?? [];
    if (kind === 1059) counts.set(reader, (counts.get(reader) ?? 0) + 1);
  }
  return counts;
};

try {
  const ana = await web.open("ana");
  await watchTasks(ana);
  await start(ana);
  await measure(`${CONTACTS} contacts looked up in two directories`, ana, () => bringPhone(ana, "601000001", contacts));
  await measure(`an offer posted to ${CONTACTS} contacts`, ana, async () => {
    await publish(ana, "Kolo");
    await isPosted(ana, "Kolo");
  });
  if (!paced) {
    const [relay] = web.relays;
    const before = relay?.stored.size ?? 0;
    await publish(ana, "Lampa");
    while ((relay?.stored.size ?? 0) < before + CONTACTS / 2) await Bun.sleep(5);
    await ana.load();
    await watchTasks(ana);
    const atReload = (relay?.stored.size ?? 0) - before;
    await measure("the rest posted after a reload in the middle", ana, () => isPosted(ana, "Lampa"));
    const counts = [...wrapsByReader([...(relay?.stored.values() ?? [])].slice(before)).values()];
    console.log(`       ${atReload} messages before the reload, ${counts.length} readers in the end, ${counts.filter((count) => count > 1).length} got it twice`);

    const twin = createPerson(web.config);
    await lookAround(twin);
    await bringPhoneHere(twin, "601000002", contacts);
    const offers = strangersOffers(await contactCircles(twin, web.config), web.config, OFFERS);
    twin.setActive(false);
    for (const event of offers) for (const one of web.relays) one.store(event);
    await ana.load();
    await watchTasks(ana);
    const hasAll = (count: number) => ana.until("all offers", (model, all) => model.market.useMarket().count + model.market.useMarket().newOffers >= all, count, 120_000);
    await measure(`${OFFERS} new offers downloaded from three relays`, ana, () => hasAll(OFFERS));
    await Bun.sleep(2000);
    for (const visit of ["first", "second"]) {
      const opened = performance.now();
      await ana.load();
      const loaded = performance.now();
      await watchTasks(ana);
      await hasAll(OFFERS);
      const shown = performance.now();
      await Bun.sleep(3000);
      console.log(`${((shown - opened) / 1000).toFixed(1)} s  ${visit} start with ${OFFERS} stored offers, the page itself ${((loaded - opened) / 1000).toFixed(1)} s: ${await longTasks(ana)}`);
    }
  }
  if (ana.errors.length > 0) console.log("errors:", ana.errors);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await web.stop();
}
process.exit();
