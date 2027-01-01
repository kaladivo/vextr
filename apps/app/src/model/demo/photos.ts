import { fail, succeed } from "../outcome";
import type { LoadedPhoto, PhotosModel } from "../photos";
import type { Id, Photo, PickedPhoto } from "../shared";
import { isPicture, newId, photo as samplePhoto, pictureUri } from "./data/make";
import type { DemoState } from "./state";
import { later, update, useDemo } from "./store";

const LOADING: LoadedPhoto = { state: "loading" };

function load({ photos: stored }: DemoState, id: Id | null): LoadedPhoto {
  if (id === null) return LOADING;
  const known = stored[id]?.loaded;
  if (known) return known;
  const uri = pictureUri(id);
  return uri ? { state: "ready", uri } : { state: "failed", reason: "gone" };
}

const setLoaded = (photo: Photo, loaded: LoadedPhoto) =>
  update(({ photos: stored }) => ({ photos: { ...stored, [photo.id]: { photo, loaded } } }));

export function uriOf(state: DemoState, id: Id): string {
  const loaded = load(state, id);
  return loaded.state === "ready" ? loaded.uri : "";
}

export const photoOf = ({ photos: stored }: DemoState, id: Id): Photo | null =>
  stored[id]?.photo ?? (isPicture(id) ? samplePhoto(id) : null);

const MAX_PIXELS = 100_000_000;

export function keepPhoto({ uri, width, height }: PickedPhoto) {
  if (!uri || width * height === 0) return fail("unreadable");
  if (width * height > MAX_PIXELS) return fail("too large");
  const photo: Photo = { id: newId("photo"), width, height, blurhash: null };
  setLoaded(photo, { state: "ready", uri });
  return succeed(photo);
}

export const photos: PhotosModel = {
  useContactPicture: () => null,
  usePendingPictures: () => [],
  allowPictures() {},
  usePhoto: (photo) => useDemo(load, photo?.id ?? null),
  allow(photo) {
    setLoaded(photo, LOADING);
    later(1000, () => setLoaded(photo, { state: "ready", uri: pictureUri("boots") ?? "" }));
  },
  addressesOf: ({ id }) => [`https://photos.example/${id}.bin`],
  /** Only the sample pictures can be there the second time. */
  retry(photo) {
    setLoaded(photo, LOADING);
    later(1000, () => {
      const uri = pictureUri(photo.id);
      setLoaded(photo, uri ? { state: "ready", uri } : { state: "failed", reason: "gone" });
    });
  },
};
