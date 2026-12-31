import { afterAll, afterEach, beforeAll, expect, setSystemTime, test } from "bun:test";
import { DAY, unixNow } from "@vextr/core";
import { copyOf, sync } from "./support/memory";
import { chatOf, createClub, meet, offersFor, openChat, publish, titles } from "./support/offers";
import { createPerson, eventually, lookAround, PICTURE, reopen, type Person } from "./support/person";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());
afterEach(() => setSystemTime());

const newPerson = async (photoServers = servers.config.photoServers) => {
  const person = createPerson({ ...servers.config, photoServers });
  await lookAround(person);
  return person;
};
const goTo = (time: number) => setSystemTime(time * 1000);

const ask = (id: string) => fetch(`${servers.config.photoServers[0]}/${id}`, { method: "HEAD" });
const deletedAt = async (id: string) => Date.parse((await ask(id)).headers.get("sunset") ?? "") / 1000;
const isKept = async (id: string) => (await ask(id)).ok;
async function until(id: string, isThere: boolean) {
  const end = Date.now() + 8000;
  while ((await isKept(id)) !== isThere) {
    if (Date.now() > end) throw new Error(isThere ? "The photo never came" : "The photo stayed");
    await Bun.sleep(50);
  }
}

const photosOf = (person: Person, draft: string) => person.drafts.useDraft(draft)?.draft.photos ?? [];
async function addPhotos(person: Person, draft = "new", count = 1): Promise<string[]> {
  const before = photosOf(person, draft).length;
  await person.drafts.addPhotos(draft, Array.from({ length: count }, () => PICTURE));
  await eventually(() => photosOf(person, draft).every(({ state }) => state === "ready"), "the upload");
  return photosOf(person, draft).slice(before).map(({ id }) => id);
}
const publishToClub = (person: Person) => publish(person, "Kolo", { to: null, clubs: [createClub(person)] });
const offerOf = (person: Person, id: string) => {
  const page = person.offers.useMyOffer(id);
  if (page.state !== "ready") throw new Error("No such offer");
  return { status: page.offer.status, photos: page.offer.photos.map((photo) => photo.id) };
};

/** A photo server that takes everything and answers a deletion in its own way. */
function startPhotoServer(onDelete: () => Response) {
  let deletions = 0;
  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      if (request.method === "DELETE") {
        deletions++;
        return onDelete();
      }
      await request.arrayBuffer();
      return Response.json({ sha256: new URL(request.url).pathname.slice(1) });
    },
  });
  return { url: `http://127.0.0.1:${server.port}`, deletions: () => deletions, stop: () => server.stop(true) };
}

test("photos leave the servers when nobody needs them any more", async () => {
  const [ana, ben] = [await newPerson(), await newPerson()];
  await meet(ana, ben);
  const [kept = "", removed = ""] = await addPhotos(ana, "new", 2);
  ana.drafts.removePhoto("new", removed);
  await until(removed, false);

  const offer = publish(ana, "Kolo", { to: "friends" });
  await eventually(() => titles(ben).includes("Kolo"), "the offer");
  // Whoever reads the published version still sees the picture, so an unfinished edit deletes nothing.
  ana.drafts.removePhoto(offer, kept);
  ana.drafts.discard(offer);
  await Bun.sleep(500);
  expect(await isKept(kept)).toBe(true);
  const [added = ""] = await addPhotos(ana, offer);
  ana.offers.end(offer);
  await Promise.all([until(kept, false), until(added, false)]);

  const chat = await openChat(ana, ben, "Stůl");
  await ana.chats.sendPhoto(chat, PICTURE);
  await ana.chats.sendPhoto(chat, PICTURE);
  const [first, second] = await eventually(() => {
    const photos = ben.chats.useMessages(chat).flatMap(({ id, content }) => (content.type === "photo" ? [{ message: id, photo: content.photo.id }] : []));
    return photos.length === 2 && photos;
  }, "both photos");
  ana.chats.deleteMessage(chat, first?.message ?? "");
  await until(first?.photo ?? "", false);
  expect(await isKept(second?.photo ?? "")).toBe(true);
  expect(chatOf(ana, chat)).not.toBeNull();
  expect((await ana.account.deleteAccount()).ok).toBe(true);
  expect(await isKept(second?.photo ?? "")).toBe(false);
}, 30_000);

test("photos of an offer that comes back are still there", async () => {
  const ana = await newPerson();
  const [active = ""] = await addPhotos(ana);
  const offer = publishToClub(ana);
  const [paused = ""] = await addPhotos(ana);
  const resting = publish(ana, "Stůl", { to: null, clubs: [createClub(ana, "Truhláři")] });
  ana.offers.pause(resting);
  const [start, old, local] = [unixNow(), copyOf(ana.cloud), new Map()];
  for (const day of [16, 30, 45, 60, 75, 90, 105]) {
    goTo(start + day * DAY);
    const again = await reopen(ana, servers.config, { local });
    await Bun.sleep(400);
    expect(await deletedAt(active)).toBeGreaterThan(again.offers.useMyOffers().active[0]?.endsAt ?? Infinity);
  }
  expect([offer, resting].map((id) => offerOf(ana, id).status)).toEqual(["active", "paused"]);
  expect(await Promise.all([active, paused].map(isKept))).toEqual([true, true]);
  // The server keeps a photo for 90 days after it was uploaded last.
  expect(await deletedAt(active)).toBeGreaterThan(start + 120 * DAY);
  ana.offers.resume(resting);
  expect(offerOf(ana, resting)).toEqual({ status: "active", photos: [paused] });

  // A phone that slept all the time knows only the first version.
  await reopen(ana, servers.config, { cloud: old });
  sync(ana.cloud, old);
  await Bun.sleep(500);
  expect(await isKept(active)).toBe(true);
}, 30_000);

test("two devices that edit one offer never publish a photo that is gone", async () => {
  const phone = await newPerson();
  const [kept = "", removed = ""] = await addPhotos(phone, "new", 2);
  const offer = publishToClub(phone);
  const laptop = await reopen(phone, servers.config);
  laptop.drafts.change(offer, { text: "Skoro nové" });
  phone.drafts.removePhoto(offer, removed);
  phone.drafts.publish(offer);
  await until(removed, false);
  laptop.drafts.publish(offer);
  expect(offerOf(phone, offer)).toEqual({ status: "active", photos: [kept] });

  // This one has the picture itself, so it uploads it again.
  const [own = ""] = await addPhotos(laptop, offer);
  laptop.drafts.publish(offer);
  laptop.drafts.change(offer, { text: "Jako nové" });
  phone.drafts.removePhoto(offer, own);
  phone.drafts.publish(offer);
  await until(own, false);
  laptop.drafts.publish(offer);
  expect(offerOf(phone, offer).photos).toEqual([kept, own]);
  await until(own, true);
});

test("a photo server that deletes nothing is not asked all the time", async () => {
  for (const status of [500, 401]) {
    const server = startPhotoServer(() => new Response(null, { status }));
    const ana = await newPerson([server.url]);
    const [photo = ""] = await addPhotos(ana);
    const before = ana.cloud.writes();
    ana.drafts.removePhoto("new", photo);
    await Bun.sleep(2000);
    expect(server.deletions()).toBe(1);
    expect(ana.cloud.writes() - before).toBeLessThan(20);
    server.stop();
  }
});

test("a deletion that waited while the photo server moved goes to the new address", async () => {
  const old = startPhotoServer(() => new Response(null, { status: 401 }));
  const moved = startPhotoServer(() => new Response(null, { status: 204 }));
  const local = new Map();
  const ana = createPerson({ ...servers.config, photoServers: [old.url] }, { local });
  await lookAround(ana);
  const [photo = ""] = await addPhotos(ana);
  ana.drafts.removePhoto("new", photo);
  await eventually(() => old.deletions() === 1, "the refused deletion");
  ana.setActive(false);

  await reopen(ana, { ...servers.config, photoServers: [moved.url], movedPhotoServers: { [old.url]: moved.url } }, { local });
  await eventually(() => moved.deletions() === 1, "the deletion at the new address");
  old.stop();
  moved.stop();
});

test("deleting the account deletes no photo a second time", async () => {
  const server = startPhotoServer(() => new Response(null, { status: 204 }));
  const ana = await newPerson([server.url]);
  const [removed = ""] = await addPhotos(ana, "new", 2);
  ana.drafts.removePhoto("new", removed);
  await eventually(() => server.deletions() === 1, "the deletion");
  expect((await ana.account.deleteAccount()).ok).toBe(true);
  expect(server.deletions()).toBe(2);
  server.stop();
});

test("a photo server that refuses a photo gets it once, until the user tries again", async () => {
  let uploads = 0;
  let isWilling = false;
  const picky = Bun.serve({
    port: 0,
    async fetch(request) {
      await request.arrayBuffer();
      uploads++;
      return isWilling ? Response.json({ sha256: new URL(request.url).pathname.slice(1) }) : new Response(null, { status: 400 });
    },
  });
  const url = `http://127.0.0.1:${picky.port}`;
  const config = { ...servers.config, photoServers: [url] };
  const local = new Map();
  const ana = createPerson(config, { local });
  await lookAround(ana);
  await eventually(() => ana.network.useNetwork().verifier.status === "connected", "the time of the verifier");
  expect(ana.network.useNetwork().servers.photos[0]?.status).toBe("idle");
  await ana.drafts.addPhotos("new", [PICTURE]);
  const stateOf = (person: Person) => photosOf(person, "new")[0]?.state;
  await eventually(() => stateOf(ana) === "failed", "the refusal");
  expect(ana.network.useNetwork().servers.photos[0]?.status).toBe("refused");

  const again = await reopen(ana, config, { local });
  await Bun.sleep(500);
  expect([stateOf(again), uploads]).toEqual(["failed", 1]);
  isWilling = true;
  again.drafts.retryPhoto("new", photosOf(again, "new")[0]?.id ?? "");
  await eventually(() => stateOf(again) === "ready", "the upload");
  expect([uploads, again.network.useNetwork().servers.photos[0]?.status]).toEqual([2, "connected"]);
  await picky.stop(true);
}, 20_000);

test("a silent photo server holds back neither uploads nor downloads", async () => {
  const silent = Bun.serve({ port: 0, idleTimeout: 0, fetch: () => new Promise<Response>(() => {}) });
  const photoServers = [`http://127.0.0.1:${silent.port}`, ...servers.config.photoServers];
  const [ana, ben] = [await newPerson(photoServers), await newPerson(photoServers)];
  await meet(ana, ben);
  await addPhotos(ana, "new", 3);
  publish(ana, "Kolo", { to: "friends" });
  const { photo } = await eventually(() => offersFor(ben)[0], "the offer");
  ben.photos.usePhoto(photo);
  await eventually(() => ben.photos.usePhoto(photo).state === "ready", "the photo from the other server", 15_000);
  await silent.stop(true);
}, 40_000);

test("the owner is told while no server has a photo of a published offer", async () => {
  let release = () => {};
  const isFree = new Promise<void>((resolve) => (release = resolve));
  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      await isFree;
      await request.arrayBuffer();
      return Response.json({ sha256: new URL(request.url).pathname.slice(1) });
    },
  });
  const [ana, ben] = await Promise.all([newPerson([`http://127.0.0.1:${server.port}`]), newPerson()]);
  await meet(ana, ben);
  await ana.drafts.addPhotos("new", [PICTURE]);
  publish(ana, "Kolo", { to: "friends" });
  const stateNow = () => ana.offers.useMyOffers().active[0]?.publishing.state;
  await eventually(() => stateNow() === "photos missing", "a note about the photo");
  release();
  await eventually(() => stateNow() === "sent", "a complete offer");
  await server.stop(true);
});
