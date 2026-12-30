import { id, NonEmptyTrimmedString100 } from "@evolu/common";

export const Schema = {
  note: { id: id("Note"), text: NonEmptyTrimmedString100 },
};
