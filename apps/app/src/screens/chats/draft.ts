import { useCallback, useState } from "react";
import { type Id, type MessageRow, model, type PickedPhoto, useUnsent } from "@/model";

type Draft = {
  readonly replyTo: MessageRow | null;
  readonly photos: readonly PickedPhoto[];
};

const NOTHING: Draft = { replyTo: null, photos: [] };

/** An answered message and photos wait there until the app closes. The text stays longer. */
const drafts = new Map<Id, Draft>();

export const hasUnsentPhotos = () => [...drafts.values()].some(({ photos }) => photos.length > 0);

export const useDraft = (chatId: Id) => {
  const text = useUnsent(chatId);
  const [draft, setDraft] = useState(() => drafts.get(chatId) ?? NOTHING);
  const change = useCallback(
    (changes: Partial<Draft>) => {
      const next = { ...(drafts.get(chatId) ?? NOTHING), ...changes };
      drafts.set(chatId, next);
      setDraft(next);
    },
    [chatId],
  );
  return {
    ...draft,
    text,
    setText: useCallback((next: string) => model.chats.setUnsent(chatId, next), [chatId]),
    setReplyTo: useCallback((replyTo: MessageRow | null) => change({ replyTo }), [change]),
    setPhotos: useCallback((photos: readonly PickedPhoto[]) => change({ photos }), [change]),
  };
};

export type DraftState = ReturnType<typeof useDraft>;
