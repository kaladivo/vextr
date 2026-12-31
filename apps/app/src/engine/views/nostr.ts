import { useEffect } from "react";
import { toNpub } from "@vextr/core";
import { byName, sorted } from "@/model/list";
import type { Follows, NostrLogin, NostrModel, PrivateLists } from "@/model/nostr";
import { matches } from "@/model/search";
import type { Parts } from "../parts";
import { useValue, view, viewOf } from "../reactive";

export function createNostrView({ state, device, nostr }: Parts) {
  const { settings } = state;

  const login = view((): NostrLogin => {
    const waiting = nostr.waiting.value;
    if (waiting) return { state: "waiting", ...waiting };
    const mine = nostr.identity.value;
    if (mine) return { state: "signed in", via: settings.shared.get("nostrVia") ?? "signer", npub: toNpub(mine.identifier.slice("nostr:".length)) };
    const extension = device.sleepsInBackground ? "not here" : nostr.isExtensionHere.value ? "ready" : "missing";
    return { state: "signed out", extension, problem: nostr.problem.value };
  });

  const followsOf = viewOf((search: string): Follows => {
    const list = nostr.follows.list.value;
    if (list.state !== "ready") return list;
    const blocked = new Set(state.friends.value.flatMap((friend) => (friend.blocked && friend.identifier ? [friend.identifier] : [])));
    const rows = list.all.filter(({ name, npub, identifier }) => !blocked.has(identifier) && matches(search, [name, npub]));
    return {
      state: "ready",
      rows: sorted(rows, byName).map(({ id, name, npub }) => ({ id, name, npub, chosen: nostr.chosen.value.has(id), isAdded: nostr.isAdded(id), isFriend: nostr.isFriend(id) })),
      chosen: list.all.filter(({ id }) => nostr.chosen.value.has(id)).length,
    };
  });

  const privateLists = view((): PrivateLists => {
    const { access, linky } = nostr.follows.privateLists.value;
    return { access: access === "not opened" && nostr.isElsewhere.value ? "elsewhere" : access, linky };
  });

  const model: NostrModel = {
    useLogin: () => useValue(login),
    startSigner: nostr.startSigner,
    connectSignerLink: nostr.connectSignerLink,
    startExtension: nostr.startExtension,
    signInWithKey: nostr.signInWithKey,
    cancelLogin: nostr.cancelLogin,
    signOut: () => void nostr.signOut(),

    useFollows(search) {
      useEffect(() => nostr.follows.openPage(), []);
      return useValue(followsOf(search));
    },
    usePrivateLists: () => useValue(privateLists),
    retryFollows: nostr.follows.load,
    openPrivateLists: nostr.follows.openAgain,
    findLinkyContacts: () => void nostr.follows.askLinky(),
    choose(ids, chosen) {
      const next = new Set(nostr.chosen.peek());
      for (const id of ids) {
        if (chosen) next.add(id);
        else next.delete(id);
      }
      nostr.chosen.value = next;
    },
    addChosen: nostr.addChosen,
  };
  return { model };
}
