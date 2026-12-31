import { batch, effect } from "@preact/signals-core";
import { useEffect } from "react";
import { isValidOffer, newOffer, reviseOffer, unixNow, type MediaFile, type Offer, type OfferDraft as CoreDraft } from "@vextr/core";
import { draftOf, draftProblems, emptyDraft, MAX_PHOTOS, previewOf, readPrice, type DraftPage, type DraftPhoto, type DraftProblem, type DraftsModel, type OfferDraft } from "@/model/drafts";
import { succeed } from "@/model/outcome";
import type { Connection, PhotoProblem } from "@/model/shared";
import type { Parts } from "../parts";
import { useValue, viewOf } from "../reactive";
import { languageOf, preferencesOf } from "../settings";
import { rowId } from "../storage/tables";
import { avatarOf, type OfferCards } from "./offerCards";

export function createDrafts({ state, photos, posting, relays, device }: Parts, cards: OfferCards) {
  const { tables, settings, people } = state;
  /** Changed since the app was opened. The others were here before. */
  const touched = new Set<string>();

  function photoWith(id: string): DraftPhoto {
    const loaded = photos.loadedOf(id).value;
    const uri = loaded.state === "ready" ? loaded.uri : "";
    const isFailed = photos.failed.value.has(id);
    return { id, uri, state: !photos.pictureOf(id) || photos.hasUploaded(id) ? "ready" : isFailed ? "failed" : "uploading" };
  }

  function draftWith(id: string): OfferDraft | null {
    const stored = tables._draft.get(rowId(id))?.draft;
    const preferences = preferencesOf(settings.shared.get("preferences"));
    if (id === "new") return stored ? { ...stored, photos: stored.photos.map((photo) => photoWith(photo.id)) } : emptyDraft(preferences.currency, languageOf(preferences, device.languages));
    const own = cards.mine.value.find(({ card }) => card.id === id);
    if (!own || own.card.status === "ended") return null;
    const { images, expiresAt } = own.own.offer;
    // Another device of mine may have taken a photo out of the offer since this edit began, and then no server has it.
    const isThere = (photo: string) => isAmong(images, photo) || photos.pictureOf(photo);
    if (stored) return { ...stored, photos: stored.photos.flatMap((photo) => (isThere(photo.id) ? [photoWith(photo.id)] : [])) };
    const offer = { ...own.card, photos: images.map(photos.photoOf), endsAt: expiresAt };
    const draft = draftOf(offer, own.own.audience, () => "", preferences.currency);
    return { ...draft, photos: draft.photos.map((photo) => photoWith(photo.id)) };
  }

  /** The preview shows one connection, because every reader has another one. */
  function example(): Connection | null {
    const known = people.value.find(({ friend, name }) => friend && name) ?? people.value.find(({ connects }) => connects);
    if (!known) return null;
    const person = { id: known.id, name: known.name, phone: known.number };
    return { via: known.friend ? "friend of" : "contact", circle: known.id, person };
  }

  const pageOf = viewOf((id: string): DraftPage | null => {
    const draft = draftWith(id);
    if (!draft) return null;
    const file = draft.photos[0] && photos.fileOf(draft.photos[0].id);
    const avatar = id === "new" ? avatarOf(rowId("new")) : avatarOf(state.keys.offer(id).pk);
    return {
      draft,
      restored: tables._draft.get(rowId(id)) !== undefined && !touched.has(id),
      problems: draftProblems(draft),
      preview: previewOf(draft, { avatar, photo: file ? photos.photoOf(file) : null, example: example() }),
    };
  });

  function change(id: string, changes: Partial<OfferDraft>) {
    const draft = draftWith(id);
    if (!draft) return;
    if (!tables._draft.get(rowId(id))) touched.add(id);
    const next = { ...draft, ...changes };
    // The pictures are in a table of their own.
    tables._draft.put(rowId(id), { draft: { ...next, photos: next.photos.map((photo) => ({ ...photo, uri: "" })) } });
  }
  const photosOf = (id: string) => draftWith(id)?.photos ?? [];

  function toCore(draft: OfferDraft): CoreDraft | null {
    const { type, side, inPerson, areas, languages, payments, remote } = draft;
    const price = readPrice(draft);
    if (!type || !side || !price) return null;
    const common = {
      side,
      text: draft.text.trim(),
      areas: inPerson ? areas : [],
      remote,
      languages,
      images: draft.photos.flatMap(({ id }) => photos.fileOf(id) ?? []),
      relays: state.offerRelays.value,
    };
    if (type !== "bitcoin") return price.type === "bitcoin" ? null : { ...common, type, title: draft.title.trim(), price, payments };
    if (price.type !== "bitcoin") return null;
    const { type: _, ...terms } = price;
    const isNetwork = (payment: string) => payment === "onchain" || payment === "lightning";
    return {
      ...common,
      type,
      title: "",
      payments: payments.filter((payment) => !isNetwork(payment)),
      terms: { ...terms, networks: (["onchain", "lightning"] as const).filter((network) => payments.includes(network)) },
    };
  }

  const publishedIn = (id: string) => cards.mine.peek().find(({ card }) => card.id === id)?.own.offer.images ?? [];
  /** Those that readers of the offer still see stay. */
  const discardPhotos = (id: string, ids: readonly string[]) =>
    photos.discard(ids.flatMap((photo) => (isAmong(publishedIn(id), photo) ? [] : (photos.fileOf(photo) ?? []))));

  function forget(id: string) {
    touched.delete(id);
    tables._draft.remove(rowId(id));
  }

  function discard(id: string) {
    discardPhotos(id, tables._draft.get(rowId(id))?.draft.photos.map((photo) => photo.id) ?? []);
    forget(id);
  }

  const model: DraftsModel = {
    useDraft(id) {
      // Pictures of an offer that is edited may not be on this device.
      useEffect(() => {
        for (const photo of photosOf(id)) photos.retry(photo.id);
      }, [id]);
      return useValue(pageOf(id));
    },
    change,
    async addPhotos(id, picked) {
      const problems: (PhotoProblem | "too many")[] = [];
      // One after another, because a phone has little memory.
      for (const photo of picked) {
        if (photosOf(id).length >= MAX_PHOTOS) {
          problems.push("too many");
          continue;
        }
        const added = await photos.add(photo);
        if (added.ok) change(id, { photos: [...photosOf(id), { id: added.value.encryptedHash, uri: "", state: "uploading" }] });
        else problems.push(added.reason);
      }
      return problems;
    },
    removePhoto(id, photoId) {
      change(id, { photos: photosOf(id).filter((photo) => photo.id !== photoId) });
      discardPhotos(id, [photoId]);
    },
    movePhoto(id, photoId, to) {
      const all = photosOf(id);
      const moved = all.find((photo) => photo.id === photoId);
      if (!moved) return;
      const others = all.filter((photo) => photo !== moved);
      change(id, { photos: [...others.slice(0, to), moved, ...others.slice(to)] });
    },
    retryPhoto: (_, photoId) => photos.retryUpload(photoId),
    discard,
    publish(id) {
      const draft = draftWith(id);
      const problems = draft ? draftProblems(draft) : [];
      const core = draft && toCore(draft);
      if (!draft || !core || problems.length > 0) return { ok: false, reason: "problems", problems };
      const now = unixNow();
      const own = cards.mine.peek().find(({ card }) => card.id === id)?.own;
      const offer: Offer = own ? reviseOffer({ ...core, ...assignedOf(own.offer) }, {}, now) : newOffer(core, now);
      if (!isValidOffer(offer)) return { ok: false, reason: "problems", problems: [{ step: "words", reason: "text too long" } satisfies DraftProblem] };
      batch(() => {
        posting.store(offer, draft.audience);
        photos.discard((own?.offer.images ?? []).filter(({ encryptedHash }) => !isAmong(offer.images, encryptedHash)));
        forget(id);
      });
      // One that this device had uploaded before may be gone, when another device of mine published without it.
      void photos.prolong(own ? offer.images.filter(({ encryptedHash }) => !isAmong(own.offer.images, encryptedHash)) : []);
      posting.wake();
      relays.follow();
      return succeed(offer.id);
    },
  };
  return {
    model,
    /** An edit has no use after its offer was ended, also by another device of mine. */
    start: () =>
      effect(() => {
        for (const { own } of cards.mine.value) if (own.offer.status === "ended" && tables._draft.get(rowId(own.offer.id))) discard(own.offer.id);
      }),
  };
}

const isAmong = (images: readonly MediaFile[], id: string) => images.some(({ encryptedHash }) => encryptedHash === id);

/** What an edit must not change. */
const assignedOf = ({ id, status, publishedAt, expiresAt, revision, editedAt }: Offer) => ({ id, status, publishedAt, expiresAt, revision, editedAt });
