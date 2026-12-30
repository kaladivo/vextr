import type { Area } from "./shared";

/** A town or a part of one. `region` tells two towns with the same name apart. */
export type Place = Pick<Area, "name" | "cell"> & { readonly region: string };

/** The distances to choose from, in kilometres. */
export const DISTANCES = [5, 10, 25, 50, 100] as const;

export type PlacesModel = {
  /** Best matches first. Searches on the device, so nobody learns what I typed. */
  usePlaces(search: string): readonly Place[];
};
