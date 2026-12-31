import { useEffect } from "react";
import { toNpub } from "@vextr/core";
import { byName, sorted } from "@/model/list";
import type { Follows, NostrLogin, NostrModel } from "@/model/nostr";
import { matches } from "@/model/search";
import type { Parts } from "../parts";
import { useValue, view, viewOf } from "../reactive";

export function createNostrView({ state, device, nostr }: Parts) {
  const { settings, tables } = state;

  const login = view((): NostrLogin => {
    const waiting = nostr.waiting.value;
    if (waiting) return { state: "waiting", ...waiting };
    const mine = nostr.identity.value;
    if (mine) return { state: "signed in", via: settings.shared.get("nostrVia") ?? "signer", npub: toNpub(mine.identifier.slice("nostr:".length)) };
    const extension = device.sleepsInBackground ? "not here" : nostr.hasExtension() ? "ready" : "missing";
    return { state: "signed out", extension, problem: nostr.problem.value };
  });

  const isChosen = (id: string) => nostr.chosen.value.has(id) || tables.contact.get(id) !== undefined;
  const followsOf = viewOf((search: string): Follows => {
    const list = nostr.follows.list.value;
    if (list.state !== "ready") return list;
    const rows = list.all.filter(({ name, npub }) => matches(search, [name, npub]));
    return {
      state: "ready",
      rows: sorted(rows, byName).map(({ id, name, npub }) => ({ id, name, npub, chosen: isChosen(id), isFriend: nostr.isFriend(id) })),
      chosen: list.all.filter(({ id }) => isChosen(id)).length,
    };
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
    usePrivateLists: () => useValue(nostr.follows.privateLists),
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
