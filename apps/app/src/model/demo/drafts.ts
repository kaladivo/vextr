import { OFFER_LIFETIME } from "@vextr/core";
import { draftOf, draftProblems, emptyDraft, MAX_PHOTOS, possibleDraft, previewOf, type DraftPage, type DraftPhoto, type DraftsModel, type OfferDraft } from "../drafts";
import { succeed } from "../outcome";
import type { Id, PickedPhoto } from "../shared";
import { avatar, newId, now } from "./data/make";
import { audienceFacts, publishOffer } from "./offers";
import { keepPhoto, photoOf, uriOf } from "./photos";
import type { DemoState, StoredMyOffer } from "./state";
import { getState, later, update, useDemo } from "./store";

function currentDraft(state: DemoState, id: Id): OfferDraft | null {
  const stored = state.drafts[id];
  if (stored) return stored.draft;
  const { currency, language } = state.preferences;
  if (id === "new") return emptyDraft(currency, language === "system" ? "cs" : language);
  const offer = state.myOffers.find((mine) => mine.id === id);
  if (!offer || offer.status === "ended") return null;
  return draftOf(offer, offer.audience, (photoId) => uriOf(state, photoId), currency);
}

function draftPage(state: DemoState, id: Id): DraftPage | null {
  const saved = currentDraft(state, id);
  if (!saved) return null;
  const draft = possibleDraft(saved);
  const [first] = draft.photos;
  const known = state.people.find(({ friend, leftOut }) => friend && !leftOut);
  return {
    draft,
    restored: state.drafts[id]?.restored ?? false,
    problems: draftProblems(draft),
    preview: previewOf(draft, {
      avatar: state.myOffers.find((mine) => mine.id === id)?.avatar ?? avatar(id),
      photo: first ? photoOf(state, first.id) : null,
      known: known ? { via: "friend of", circle: known.id, person: { id: known.id, name: known.name, phone: known.number } } : null,
      clubs: audienceFacts(state).clubs,
    }),
  };
}

function change(id: Id, changes: Partial<OfferDraft>) {
  update((state) => {
    const draft = currentDraft(state, id);
    if (!draft) return {};
    const { restored = false } = state.drafts[id] ?? {};
    return { drafts: { ...state.drafts, [id]: { draft: { ...draft, ...changes }, restored } } };
  });
}

const photosOf = (id: Id) => currentDraft(getState(), id)?.photos ?? [];

const setPhoto = (id: Id, photoId: Id, state: DraftPhoto["state"]) =>
  change(id, { photos: photosOf(id).map((photo) => (photo.id === photoId ? { ...photo, state } : photo)) });

function upload(id: Id, photoId: Id) {
  setPhoto(id, photoId, "uploading");
  later(1500, () => {
    if (getState().drafts[id]) setPhoto(id, photoId, getState().status.offline ? "failed" : "ready");
  });
}

function addPhoto(id: Id, picked: PickedPhoto) {
  if (photosOf(id).length >= MAX_PHOTOS) return "too many";
  const kept = keepPhoto(picked);
  if (!kept.ok) return kept.reason;
  change(id, { photos: [...photosOf(id), { id: kept.value.id, uri: picked.uri, state: "uploading" }] });
  upload(id, kept.value.id);
  return null;
}

function discard(id: Id) {
  update(({ drafts: all }) => ({ drafts: Object.fromEntries(Object.entries(all).filter(([other]) => other !== id)) }));
}

export const drafts: DraftsModel = {
  useDraft: (id) => useDemo(draftPage, id),
  change,
  addPhotos: async (id, picked) => picked.map((photo) => addPhoto(id, photo)).filter((problem) => problem !== null),
  removePhoto: (id, photoId) => change(id, { photos: photosOf(id).filter((photo) => photo.id !== photoId) }),
  movePhoto(id, photoId, to) {
    const photos = photosOf(id);
    const moved = photos.find((photo) => photo.id === photoId);
    if (!moved) return;
    const others = photos.filter((photo) => photo !== moved);
    change(id, { photos: [...others.slice(0, to), moved, ...others.slice(to)] });
  },
  retryPhoto: upload,
  discard,
  publish(id) {
    const state = getState();
    const page = draftPage(state, id);
    if (!page?.preview || page.problems.length > 0) return { ok: false, reason: "problems", problems: page?.problems ?? [] };
    const { draft, preview } = page;
    const offerId = id === "new" ? newId("my-offer") : id;
    const photos = draft.photos.map((photo) => photoOf(state, photo.id)).filter((photo) => photo !== null);
    const before = state.myOffers.find((offer) => offer.id === offerId);
    const offer: StoredMyOffer = {
      ...preview,
      id: offerId,
      connections: [],
      status: before?.status ?? "active",
      photo: photos[0] ?? null,
      photos,
      audience: draft.audience,
      publishing: { state: "waiting for connection" },
      endsAt: now() + OFFER_LIFETIME,
    };
    update({ myOffers: [offer, ...state.myOffers.filter((other) => other !== before)] });
    discard(id);
    publishOffer(offerId);
    return succeed(offerId);
  },
};
