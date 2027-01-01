import { signal } from "@preact/signals-core";
import { useEffect } from "react";
import type { Access, AppModel, AppStatus } from "@/model/app";
import type { Model } from "@/model/model";
import { done, fail } from "@/model/outcome";
import type { LoadedPhoto, PhotosModel } from "@/model/photos";
import { RULES, type Session } from "@/model/session";
import type { Config } from "./config";
import type { Device } from "./device/device";
import { eraseAccount } from "./erase";
import { createParts } from "./parts";
import { useValue, view, viewOf } from "./reactive";
import { createSession } from "./session";
import { rowId } from "./storage/tables";
import { createAccount } from "./views/account";
import { createChatsView } from "./views/chats";
import { createClubs } from "./views/clubs";
import { createDrafts } from "./views/drafts";
import { createInvites } from "./views/invites";
import { createMarket } from "./views/market";
import { createMyOffers } from "./views/myOffers";
import { createNetwork } from "./views/network";
import { createNostrView } from "./views/nostr";
import { createOfferCards } from "./views/offerCards";
import { createPeople } from "./views/people";
import { createPhone } from "./views/phone";
import { createPlaces } from "./views/places";
import { createRevealView } from "./views/reveal";

/** Everything the screens read and do, on top of a device. */
export function createModel(config: Config, device: Device): Model {
  const parts = createParts(config, device);
  const { state, offers, relays, notices, photos, prices, friends, checks, directories } = parts;

  const cards = createOfferCards(parts);
  const chats = createChatsView(parts, cards);
  const market = createMarket(parts, cards, chats);
  const myOffers = createMyOffers(parts, cards, chats);
  const drafts = createDrafts(parts, cards, myOffers);
  const session = createSession(parts, () => {
    const stops = [market.start(), drafts.start(), notices.start(market.arrived, friends.questions, offers.mine, chats.isOver)];
    return () => {
      for (const stop of stops) stop();
      invites.stop();
    };
  });
  const invites = createInvites(parts);

  const status = view((): AppStatus => {
    const offline = relays.isOffline.value;
    return {
      offline,
      queued: offline ? chats.queued.value + myOffers.queued.value : 0,
      storage: state.database.value?.health.value ?? "fine",
      wrongClock: directories.isClockWrong.value,
      blocked: session.blocked.value,
    };
  });
  const stage = view((): Session => {
    const hasAgreed = (state.settings.shared.get("rules") ?? 0) >= RULES;
    return session.stage.value.state === "ready" && !hasAgreed ? { state: "rules" } : session.stage.value;
  });
  const rateOf = viewOf(prices.rate);
  const badges = view(() => ({ chats: chats.unread.value, people: checks.questions.value.length + friends.questions.value.length }));
  const camera = signal<Access>("not asked");
  void device.camera.access().then((access) => {
    camera.value = access;
  });

  const app: AppModel = {
    useStatus: () => useValue(status),
    useBadges: () => useValue(badges),
    retryConnection: relays.reconnect,
    takeOver: () => void session.takeOver(),
    restart: device.restart,
    saved: async () => (await state.database.peek()?.saved()) ?? true,
    useCamera: () => useValue(camera),
    async askForCamera() {
      camera.value = await device.camera.ask();
    },
    openSystemSettings: device.openSettings,
    setNoticeText: notices.setText,
    useOpenedNotice: () => useValue(notices.opened),
    forgetOpenedNotice: () => {
      notices.opened.value = null;
    },
  };

  const noPicture = signal<LoadedPhoto>({ state: "loading" });
  const { follows } = parts.nostr;
  const pictureOf = viewOf((id: string) => {
    const url = follows.pictures.value.get(id);
    return url && follows.allowed.value.has(url) ? url : null;
  });
  const thumbnailOf = viewOf((id: string) => parts.addressBook.pictures.value?.get(id) ?? null);

  const photosModel: PhotosModel = {
    useContactPicture(id) {
      const url = useValue(pictureOf(id));
      const thumbnail = useValue(thumbnailOf(id));
      const key = url ? rowId(url) : "";
      useEffect(() => (url ? photos.watch(key, url) : undefined), [key, url]);
      const loaded = useValue(key ? photos.loadedOf(key) : noPicture);
      return url && loaded.state === "ready" ? loaded.uri : thumbnail;
    },
    usePendingPictures(ids) {
      const pictures = useValue(follows.pictures);
      const allowed = useValue(follows.allowed);
      return ids.flatMap((id) => {
        const url = pictures.get(id);
        return url && !allowed.has(url) ? [url] : [];
      });
    },
    allowPictures(urls) {
      follows.allowed.value = new Set([...follows.allowed.peek(), ...urls]);
    },
    usePhoto(photo) {
      const id = photo?.id ?? "";
      useEffect(() => (id ? photos.watch(id) : undefined), [id]);
      return useValue(id ? photos.loadedOf(id) : noPicture);
    },
    allow: ({ id }) => photos.allow(id),
    retry: ({ id }) => photos.retry(id),
    addressesOf: ({ id }) => photos.fileOf(id)?.urls ?? [],
  };

  void session.start();

  return {
    app,
    session: {
      useSession: () => useValue(stage),
      lookAround: () => void session.lookAround(),
      agreeToRules: () => state.settings.shared.set("rules", RULES),
      restore: session.restore,
      keepWaiting: session.keepWaiting,
      startFresh: session.startFresh,
      finishRestore: () => void session.finishRestore(),
      cancelRestore: () => void session.cancelRestore(),
      async erase(recoveryKey) {
        if (!session.isOpen(recoveryKey)) return eraseAccount(config, device, recoveryKey);
        return (await session.erase()) ? done : fail("incomplete");
      },
    },
    phone: createPhone(parts).model,
    nostr: createNostrView(parts).model,
    invites: invites.model,
    market: market.model,
    offers: myOffers.model,
    drafts: drafts.model,
    chats: chats.model,
    reveal: createRevealView(parts).model,
    people: createPeople(parts, chats).model,
    clubs: createClubs(parts, myOffers).model,
    account: createAccount(parts, session).model,
    network: createNetwork(parts).model,
    prices: { useRate: (currency) => useValue(rateOf(currency)) },
    photos: photosModel,
    places: createPlaces().model,
  };
}
