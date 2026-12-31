import { mkdtempSync, rmSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { allowLocalServers } from "@vextr/core";
import type { Config } from "@/engine/config";
import { fill, stayOnline, type Together } from "./engines";
import { DEFAULT_PORT, peopleFile, readPeople, readStack, writePeople, type People } from "./folder";
import { planNetwork, type Network, type PlannedPerson } from "./network";

const { values: options, positionals: [typed] } = parseArgs({
  allowPositionals: true,
  options: {
    port: { type: "string", default: DEFAULT_PORT },
    seed: { type: "string", default: "1" },
    online: { type: "string", default: "0" },
    /** Only for the processes that this program starts: which one of how many. */
    part: { type: "string" },
  },
});

/** Half of the computer stays free. */
const PROCESSES = Math.ceil(availableParallelism() / 2);
const PEOPLE_PER_PROCESS = 25;

const fail = (problem: string): never => {
  console.error(problem);
  process.exit(1);
};

const { port } = options;
const config = readStack(port) ?? fail(`No stack has run on port ${port}. Start one with: bun run dev`);
const isRunning = await fetch(`${config.verifier.baseUrl}/health`).then(({ ok }) => ok, () => false);
if (!isRunning) fail(`The stack on port ${port} is not running. Start it with: bun run dev`);
allowLocalServers(config.localHost);

const existing = readPeople(port);
const [count, seed] = [Number(typed ?? existing?.count ?? 50), Number(typed ? options.seed : (existing?.seed ?? options.seed))];
if (!Number.isInteger(count) || count < 2) fail("How many people? For example: bun run dev:people 50");
const network = planNetwork(count, seed);

const folder = mkdtempSync(join(tmpdir(), "vextr-people-"));
process.chdir(folder);
process.on("exit", () => rmSync(folder, { recursive: true, force: true }));
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => process.exit(1));

/** Fills a part of the network. The first process passes on what each part found out. */
async function work(part: string) {
  const [own = 0, parts = 1] = part.split("/").map(Number);
  const together: Together = async (step, found) => {
    const answer = new Promise<Readonly<Record<string, never>>>((resolve) => void process.once("message", resolve));
    process.send?.({ step, found });
    return answer;
  };
  await fill(network, config as Config, { mine: (index) => index % parts === own, together });
  process.exit();
}

async function lead() {
  if (existing && (existing.count !== count || existing.seed !== seed))
    fail(`The stack already has ${existing.count} people with seed ${existing.seed}. Start it with --empty for others`);
  if (existing && !existing.people) fail("The people are only half there, because the last run was interrupted. Start the stack with --empty");
  if (!existing) {
    writePeople(port, { count, seed, people: null });
    await fillInParts();
    writePeople(port, { count, seed, people: network.people.map(describe) });
  }
  const introduced = introduce(network);
  const others = network.people.filter((person) => !introduced.has(person));
  const online = others.slice(0, Number(options.online));
  if (online.length === 0) process.exit();
  await Promise.all(online.map((plan) => stayOnline(plan, config as Config)));
  console.log(`\n${online.length} of them stay online, take every request and answer every message. Ctrl+C ends it.\n${online.map(({ name }) => name).join(", ")}`);
}

async function fillInParts() {
  const start = performance.now();
  const parts = Math.min(PROCESSES, Math.ceil(count / PEOPLE_PER_PROCESS));
  let answers: Readonly<Record<string, unknown>>[] = [];
  const workers = Array.from({ length: parts }, (_, i) =>
    Bun.spawn(["bun", import.meta.path, String(count), "--seed", String(seed), "--port", port, "--part", `${i}/${parts}`], {
      stdio: ["ignore", "inherit", "inherit"],
      ipc({ step, found }: { readonly step: string; readonly found: Readonly<Record<string, unknown>> }) {
        answers.push(found);
        if (answers.length < parts) return;
        console.log(`${((performance.now() - start) / 1000).toFixed(0).padStart(5)} s  ${count} people ${step}`);
        const all = Object.assign({}, ...answers) as Readonly<Record<string, unknown>>;
        answers = [];
        for (const worker of workers) worker.send(all);
      },
    }),
  );
  process.on("exit", () => workers.forEach((worker) => worker.kill()));
  await Promise.all(workers.map(({ exited }) => exited.then((code) => code === 0 || fail("The people did not get ready. Start the stack with --empty and try again"))));
}

const nameOf = (index: number) => network.people[index]?.name ?? "";
function describe({ name, recoveryKey, number, friends, offers }: PlannedPerson): NonNullable<People["people"]>[number] {
  return { name, recoveryKey, number, friends: friends.map(nameOf), offers: offers.map(({ title, type, side }) => title || `${side} ${type}`) };
}

/** Names the most different ones, to log in as. Nobody else plays them. */
function introduce({ people, chats }: Network): ReadonlySet<PlannedPerson> {
  const chatsOf = ({ index }: PlannedPerson) => chats.filter(({ guest, host }) => guest === index || host === index).length;
  const shown = new Set<PlannedPerson>();
  const show = (why: string, value: (person: PlannedPerson) => number) => {
    const [person] = people.filter((one) => !shown.has(one)).toSorted((one, other) => value(other) - value(one));
    if (!person) return;
    shown.add(person);
    const { name, tongue, town, number, friends, contacts, offers } = person;
    console.log(`
${why}: ${name}, ${town}, ${tongue}, ${number ?? "no number"}
  ${person.recoveryKey}
  friends: ${friends.length} (${friends.slice(0, 5).map(nameOf).join(", ")}${friends.length > 5 ? " …" : ""})
  saved numbers: ${contacts.length}, offers: ${offers.length}, chats: ${chatsOf(person)}`);
  };
  console.log("\nPeople to log in as with their recovery key:");
  show("Most friends", ({ friends }) => friends.length);
  show("Most chats", chatsOf);
  show("Friends from nostr", ({ follows }) => follows.length);
  show("No phone number", ({ number, friends }) => (number ? 0 : friends.length));
  show("Few friends", ({ friends }) => -friends.length);
  console.log(`\nAll ${people.length} are in ${peopleFile(port)}`);
  return shown;
}

if (options.part) await work(options.part);
else await lead();
