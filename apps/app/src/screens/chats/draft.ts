import { useCallback, useState } from "react";
import type { Id, MessageRow, PickedPhoto } from "@/model";

type Draft = {
  readonly text: string;
  readonly replyTo: MessageRow | null;
  readonly photos: readonly PickedPhoto[];
};

const NOTHING: Draft = { text: "", replyTo: null, photos: [] };

/** What was started in a chat waits there until the app closes. */
const drafts = new Map<Id, Draft>();

export const useDraft = (chatId: Id) => {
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
    setText: useCallback((text: string) => change({ text }), [change]),
    setReplyTo: useCallback((replyTo: MessageRow | null) => change({ replyTo }), [change]),
    setPhotos: useCallback((photos: readonly PickedPhoto[]) => change({ photos }), [change]),
  };
};

export type DraftState = ReturnType<typeof useDraft>;
