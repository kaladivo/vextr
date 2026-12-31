import { batch, signal } from "@preact/signals-core";
import { useLayoutEffect } from "react";
import { circleFromSecret, MAX_NAME, newFriendInvite, parseLink, toAppLink, toWebLink, unixNow, type FriendInvite } from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import type { Invite, InvitesModel, MyCode } from "@/model/invites";
import { fail, succeed } from "@/model/outcome";
import type { NamedPerson } from "@/model/shared";
import type { Parts } from "../parts";
import { useValue, view } from "../reactive";
import { rowId } from "../storage/tables";
import { clubRowId } from "./clubs";

export function createInvites({ state, friends }: Parts) {
  const { tables, settings, tokens, peopleByPeer, minute, config } = state;
  const code = signal<FriendInvite | null>(null);

  function newInvite() {
    const name = settings.shared.get("name");
    if (!name) return null;
    const { invite, token } = newFriendInvite(state.keys.discovery("qr").pk, name, state.namedInbox.value, unixNow());
    tables.token.put(rowId(token.token), { token: token.token, name, expiresAt: token.expiresAt });
    return invite;
  }
  const newCode = () => batch(() => void (code.value = newInvite() ?? code.value));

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
    return { state: isOver ? "expired" : "ready", name, link: toWebLink(invite, config.webApp), expiresAt: invite.expiresAt };
  });

  function problemOf({ pubkey, expiresAt }: FriendInvite) {
    // An invite is often the first thing somebody opens, before there is an account with a key.
    if (state.root.value && pubkey === state.keys.discovery("qr").pk) return "own code";
    if (tables.friend.get(rowId(pubkey))?.blocked) return "blocked";
    return expiresAt <= unixNow() ? "expired" : null;
  }

  function knownFriend({ pubkey }: FriendInvite): NamedPerson | null {
    const known = peopleByPeer.value.get(pubkey);
    return known ? { id: known.id, name: known.name } : null;
  }

  function read(text: string): Invite {
    const invite = text.split(/\s+/).map(parseLink).find((found) => found !== null);
    if (!invite) return { type: "unknown" };
    const [link, appLink] = [toWebLink(invite, config.webApp), toAppLink(invite)];
    if (invite.type === "friend") {
      const friend = knownFriend(invite);
      return { type: "friend", link, appLink, name: invite.name, friend, problem: friend ? null : problemOf(invite) };
    }
    const club = state.clubs.value.find((known) => known.id === clubRowId(invite.secret));
    return {
      type: "club",
      link,
      appLink,
      name: invite.name,
      circle: circleFromSecret(secp, invite.secret).key.pk,
      relays: invite.relays.filter((relay) => !state.trustedRelays.peek().has(relay)).map((relay) => new URL(relay).host),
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
    newLink() {
      const invite = newInvite();
      return invite && toWebLink(invite, config.webApp);
    },
    read,
    async addFriend(link, names) {
      const invite = parseLink(link);
      if (invite?.type !== "friend") return fail("unknown");
      const known = knownFriend(invite);
      if (known) {
        friends.greetAgain(invite.pubkey, invite.token);
        return succeed(known);
      }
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
  };
  return { model, stop: () => void (code.value = null) };
}
