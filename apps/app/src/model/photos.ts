import type { Photo } from "./shared";

export type LoadedPhoto =
  | { readonly state: "loading" }
  | { readonly state: "ready"; readonly uri: string }
  /** The author chose a server that this app does not know. It would see my IP address, so ask first, then `allow`. */
  | { readonly state: "asks first"; readonly server: string }
  | { readonly state: "failed"; readonly reason: "offline" | "gone" | "damaged" };

export type PhotosModel = {
  /** A local thumbnail, or a Nostr picture whose server I agreed to contact. */
  useContactPicture(id: string): string | null;
  usePendingPictures(ids: readonly string[]): readonly string[];
  allowPictures(urls: readonly string[]): void;
  /** Loads while the component is mounted, so use it only for photos on screen. Null gives `loading`. */
  usePhoto(photo: Photo | null): LoadedPhoto;
  allow(photo: Photo): void;
  retry(photo: Photo): void;
  /** Where its encrypted copies are, without the key to them. */
  addressesOf(photo: Photo): readonly string[];
};
