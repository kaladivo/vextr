import { batch, signal } from "@preact/signals-core";
import { useLayoutEffect } from "react";
import { circleFromSecret, MAX_NAME, newFriendInvite, parseLink, toAppLink, toWebLink, unixNow, type FriendInvite } from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import type { Invite, InvitesModel, MyCode } from "@/model/invites";
import { fail, succeed } from "@/model/outcome";
import type { Parts } from "../parts";
import { useValue, view } from "../reactive";
import { rowId } from "../storage/tables";
import { clubRowId } from "./clubs";

export function createInvites({ state, friends }: Parts) {
  const { tables, settings, tokens, peopleByPeer, minute, config } = state;
  const code = signal<FriendInvite | null>(null);

  function newCode() {
    const name = settings.shared.get("name");
    if (!name) return;
    const { invite, token } = newFriendInvite(state.keys.discovery("qr").pk, name, state.inboxRelays.value, unixNow());
    batch(() => {
      tables.token.put(rowId(token.token), { token: token.token, name, expiresAt: token.expiresAt });
      code.value = invite;
    });
  }

  const usedBy = ({ token }: FriendInvite) => tokens.value.find((known) => known.token === token)?.usedBy ?? null;

  const myCode = view((): MyCode => {
    const name = settings.shared.get("name");
    const invite = code.value;
    if (!name || !invite) return { state: "needs name" };
    const peer = usedBy(invite);
    const friend = peer && peopleByPeer.value.get(peer);
    if (friend) return { state: "used", name, friend: { id: friend.id, name: friend.name } };
    // The minute can lag behind, and it must not call an old code good.
    const isOver = peer !== null || invite.expiresAt <= Math.max(minute.value, unixNow());
    return { state: isOver ? "expired" : "ready", name, qr: toAppLink(invite), link: toWebLink(invite, config.webApp), expiresAt: invite.expiresAt };
  });

  function problemOf({ pubkey, expiresAt }: FriendInvite) {
    if (state.root.value && pubkey === state.keys.discovery("qr").pk) return "own code";
    if (peopleByPeer.value.has(pubkey)) return "already friends";
    if (tables.friend.get(rowId(pubkey))?.blocked) return "blocked";
    return expiresAt <= unixNow() ? "expired" : null;
  }

  function read(text: string): Invite {
    const link = text.trim();
    const invite = parseLink(link);
    if (!invite) return { type: "unknown" };
    if (invite.type === "friend") {
      const problem = problemOf(invite);
      // Later, because a screen may read a link while it is drawn.
      if (problem === "already friends") queueMicrotask(() => friends.greetAgain(invite.pubkey, invite.token));
      return { type: "friend", link, name: invite.name, problem };
    }
    const club = state.clubs.value.find((known) => known.id === clubRowId(invite.secret));
    return {
      type: "club",
      link,
      name: invite.name,
      circle: circleFromSecret(secp, invite.secret).key.pk,
      relays: invite.relays.map((relay) => new URL(relay).host),
      problem: club ? "already in" : null,
    };
  }

  const model: InvitesModel = {
    useMyCode() {
      // Before the first paint, or a screen would ask for the name again.
      useLayoutEffect(() => {
        const invite = code.peek();
        if (!invite || invite.expiresAt <= unixNow() || usedBy(invite)) newCode();
      }, []);
      return useValue(myCode);
    },
    setMyName(typed) {
      settings.shared.set("name", typed.trim().slice(0, MAX_NAME) || null);
      code.value = null;
      newCode();
    },
    newCode,
    read,
    async addFriend(link, names) {
      const invite = parseLink(link);
      if (invite?.type !== "friend") return fail("unknown");
      const problem = problemOf(invite);
      if (problem) return fail(problem);
      const [nickname, myName] = [names.nickname, names.myName].map((name) => name.trim().slice(0, MAX_NAME)) as [string, string];
      if (!nickname || !myName) return fail("no name");
      batch(() => {
        friends.add({ peer: invite.pubkey, relays: invite.relays, token: invite.token }, { nickname, myName });
        if (!settings.shared.get("name")) settings.shared.set("name", myName);
      });
      return succeed({ id: rowId(invite.pubkey), name: nickname });
    },
    appLink: config.webApp,
  };
  return { model, stop: () => void (code.value = null) };
}
