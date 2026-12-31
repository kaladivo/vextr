import { noFilters } from "@/model/filters";
import { readInvite } from "../support/invites";
import { createPerson, eventually, lookAround } from "../support/person";
import { offer, start } from "./steps";
import { startWeb, type BrowserPerson } from "./web";

const ROUNDS = 10;
/** WebKit was late only in pages that had been quiet for more than a second. */
const QUIET = 2500;
const UNTIL_RELOAD = 800;

const web = await startWeb({ site: Bun.argv[2] });

type Check = {
  readonly change: (value: string) => Promise<unknown>;
  readonly find: (value: string) => Promise<{ readonly found: boolean }>;
  /** One value for each round. */
  readonly values?: readonly string[];
};

async function open(person: BrowserPerson) {
  await person.load();
  await person.until("the account", (model) => model.session.useSession().state === "ready");
}

/** Changes something in a quiet page and reloads it soon after that. */
async function check(what: string, prepare: (person: BrowserPerson) => Check | Promise<Check>) {
  const person = await web.open(what);
  await start(person);
  const { change, find, values = Array.from({ length: ROUNDS }, (_, round) => `Change ${round}`) } = await prepare(person);
  const lost: string[] = [];
  for (const value of values) {
    await open(person);
    await Bun.sleep(QUIET);
    await change(value);
    await Bun.sleep(UNTIL_RELOAD);
    await open(person);
    if (!(await find(value)).found) lost.push(value);
  }
  await Bun.sleep(QUIET);
  const back = (await Promise.all(lost.map(find))).filter(({ found }) => found).length;
  console.log(`${what}: ${lost.length} of ${values.length} lost, ${back} of them came back`);
  return lost.length;
}

const filters = (person: BrowserPerson): Check => ({
  change: (value) => person.act((model, search) => model.market.setFilters(search), { ...noFilters("CZK"), search: value }),
  find: (value) => person.until("filters", (model, search) => ({ found: model.market.useFilters().search === search }), value),
});

const draft = (person: BrowserPerson): Check => ({
  change: (value) => person.act((model, title) => model.drafts.change("new", { title }), value),
  find: (value) => person.until("a draft", (model, title) => ({ found: model.drafts.useDraft("new")?.draft.title === title }), value),
});

const ownOffer = (person: BrowserPerson): Check => ({
  async change(value) {
    await person.act((model, changes) => {
      model.drafts.change("new", changes);
      void model.drafts.publish("new");
    }, { ...offer, title: value });
  },
  find: (value) => person.until("offers", (model, title) => ({ found: model.offers.useMyOffers().active.some((own) => own.title === title) }), value),
});

async function friend(person: BrowserPerson): Promise<Check> {
  const invites = Array.from({ length: ROUNDS }, async (_, i) => {
    const host = createPerson(web.config);
    await lookAround(host);
    host.invites.setMyName(`Friend ${i}`);
    return readInvite(host);
  });
  return {
    values: await Promise.all(invites),
    async change(value) {
      await person.act((model, link) => {
        void model.invites.addFriend(link, { nickname: "Friend", myName: "Ana" });
      }, value);
    },
    find: (value) =>
      person.until("an invite", (model, link) => {
        const invite = model.invites.read(link);
        return { found: invite.type === "friend" && invite.friend !== null };
      }, value),
  };
}

async function message(person: BrowserPerson): Promise<Check> {
  const host = createPerson(web.config);
  await lookAround(host);
  host.invites.setMyName("Host");
  await person.act((model, link) => model.invites.addFriend(link, { nickname: "Host", myName: "Ana" }), readInvite(host));
  await eventually(() => host.people.usePeople().friends === 1, "a friend");
  host.drafts.change("new", offer);
  await host.drafts.publish("new");
  const offerId = await person.until("the offer", (model) => {
    const [row] = model.market.useMarket().rows;
    return row?.type === "offer" && row.offer.id;
  });
  await person.act((model, id) => model.market.request(id, "Hi"), offerId);
  const chat = await eventually(() => host.chats.useChats("").requests[0]?.id, "a request");
  host.chats.accept(chat);
  await person.until("an open chat", (model, id) => {
    const page = model.chats.useChat(id);
    return page.state === "ready" && page.chat.phase.type === "open";
  }, chat);
  return {
    change: (value) => person.act((model, { id, text }) => void model.chats.sendText(id, text, null), { id: chat, text: value }),
    find: (value) =>
      person.until("messages", (model, { id, text }) => ({
        found: model.chats.useMessages(id).some(({ content }) => content.type === "text" && content.text === text),
      }), { id: chat, text: value }),
  };
}

try {
  const lost = await Promise.all([check("filters", filters), check("draft", draft), check("offer", ownOffer), check("friend", friend), check("message", message)]);
  process.exitCode = lost.some((count) => count > 0) ? 1 : 0;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await web.stop();
}
process.exit();
