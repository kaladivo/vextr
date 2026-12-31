import { batch } from "@preact/signals-core";
import { answerWithOtherFields, MAX_NAME, SignerError, type RevealField } from "@vextr/core";
import { done, fail, succeed } from "@/model/outcome";
import type { RevealModel } from "@/model/reveal";
import type { Parts } from "../parts";
import { useValue, view } from "../reactive";
import { NotSet } from "../reveal";
import { rowId } from "../storage/tables";

export function createRevealView({ state, friends, chatsState, chats, reveal, directories, discovery, nostr }: Parts) {
  const { tables } = state;
  const details = view(() => reveal.details.value);
  const find = (chatId: string) => chatsState.chats.peek().get(chatId);

  /** Their question that is on the screen, if it is still the open one. */
  function questionOf(chatId: string, questionId: string) {
    const open = find(chatId)?.state.reveal.open;
    return open?.by === "them" && open.id === questionId ? open : null;
  }

  function problemWith(fields: readonly RevealField[]) {
    if (fields.length === 0) return "nothing chosen";
    return reveal.isMissing(fields) ? "not set" : null;
  }

  const model: RevealModel = {
    useMyDetails: () => useValue(details),
    ask(chatId, fields) {
      const problem = problemWith(fields);
      if (problem) return fail(problem);
      const request = find(chatId)?.state.request;
      if (request) chats.say(chatId, { type: "reveal-ask", re: request.id, fields });
      return done;
    },
    async accept(chatId, questionId) {
      const question = questionOf(chatId, questionId);
      if (!question) return fail("question changed");
      try {
        await chats.answer(chatId, question.id, question.fields);
        return done;
      } catch (error) {
        if (error instanceof NotSet) return fail("not set");
        return fail(error instanceof SignerError && error.code === "refused" ? "signer refused" : "signer unreachable");
      }
    },
    askInstead(chatId, questionId, fields) {
      const problem = problemWith(fields);
      if (problem) return fail(problem);
      const [question, request] = [questionOf(chatId, questionId), find(chatId)?.state.request];
      if (!question || !request) return fail("question changed");
      for (const content of answerWithOtherFields(question, request.id, fields)) chats.say(chatId, content);
      return done;
    },
    decline(chatId, questionId) {
      if (questionOf(chatId, questionId)) chats.say(chatId, { type: "reveal-no", re: questionId });
    },
    addAsFriend(chatId, typed) {
      const chat = find(chatId);
      const theirs = chat ? reveal.theirsOf(chat) : null;
      const [identifier] = theirs?.identifiers ?? [];
      if (!theirs || !identifier) return fail("needs phone or npub");
      if (reveal.friendshipOf(theirs) === "friends") return fail("already friends");
      if (state.friends.peek().some((friend) => friend.blocked && friend.identifier && theirs.identifiers.includes(friend.identifier))) return fail("blocked");
      const name = typed.trim().slice(0, MAX_NAME) || theirs.name || theirs.phone?.number || "";
      batch(() => {
        for (const known of theirs.identifiers) {
          tables.contact.put(rowId(known), { identifier: known, name: tables.contact.get(rowId(known))?.name || name, leftOut: false });
          friends.welcomeBack(known);
        }
      });
      directories.lookUpAdded(theirs.identifiers.filter((known) => known.startsWith("tel:")));
      const follows = theirs.identifiers.filter((known) => known.startsWith("nostr:"));
      if (follows.length > 0) void nostr.lookUp(follows).then(discovery.lookSoon, () => {});
      return succeed(rowId(identifier));
    },
  };

  return { model };
}
