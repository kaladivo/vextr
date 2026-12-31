import { readTag, tagValue, type NostrEvent, type Tag } from "./event";
import { parsed, readArray, readHex, readJson, readText } from "./parse";
import type { Hex } from "./secp";

/** The public follows of NIP-02 and the sets of NIP-51, whose members may be private. */
export const CONTACT_KIND = { follows: 3, set: 30000 } as const;

/** Whom the author marked, and the name they gave them. */
export type ListedContact = { readonly pubkey: Hex; readonly petname: string | null };

/** As much as a NIP-44 payload can hold here. */
const MAX_PRIVATE_TAGS = 200_000;
const MAX_PETNAME = 60;
const UNWANTED = /^(mutes?|muted|blocks?|blocked|ignored?|spam|spammers?)([ _-]?(lists?|people|users|accounts))?$/i;

/** The newest version of every list of one author. */
export function currentLists(events: readonly NostrEvent[]): NostrEvent[] {
  const lists = new Map<string, NostrEvent>();
  for (const event of events) {
    const address = event.kind === CONTACT_KIND.set ? `set:${tagValue(event, "d") ?? ""}` : "follows";
    const known = lists.get(address);
    if (!known || event.created_at > known.created_at || (event.created_at === known.created_at && event.id < known.id)) lists.set(address, event);
  }
  return [...lists.values()];
}

/** Some apps keep the people somebody does not want to see in a set, too. */
export const isUnwanted = (tags: readonly Tag[]) =>
  tags.some(([name, value = ""]) => (name === "d" || name === "title" || name === "name") && UNWANTED.test(value.trim()));

/** Reads what a signer decrypted. Anything else than a list of tags holds nobody. */
export function parsePrivateTags(text: string): Tag[] {
  const tags = parsed(() =>
    readArray(readJson(readText(text, "private tags", MAX_PRIVATE_TAGS), "private tags"), "private tags", (tag) => parsed(() => readTag(tag))),
  );
  return tags?.flatMap((tag) => (tag ? [tag] : [])) ?? [];
}

export const contactsIn = (tags: readonly Tag[]): ListedContact[] =>
  tags.flatMap(([name, value, , petname]) => {
    const pubkey = name === "p" ? parsed(() => readHex(value?.toLowerCase(), "pubkey")) : null;
    return pubkey ? [{ pubkey, petname: petname?.trim().slice(0, MAX_PETNAME) || null }] : [];
  });
