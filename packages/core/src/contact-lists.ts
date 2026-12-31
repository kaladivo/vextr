import { readTag, tagValue, type NostrEvent, type Tag } from "./event";
import { cleanText } from "./net/message";
import { parsed, readArray, readHex, readJson, readText } from "./parse";
import type { Hex } from "./secp";

/** The public follows of NIP-02 and the sets of NIP-51, whose members may be private. */
export const CONTACT_KIND = { follows: 3, set: 30000 } as const;

/** Whom the author marked, and the name they gave them. */
export type ListedContact = { readonly pubkey: Hex; readonly petname: string | null };

/** As much as a NIP-44 payload can hold here. */
const MAX_PRIVATE_TAGS = 200_000;
const MAX_NAME = 60;
/** Line breaks, and characters that turn the direction of a text. */
const BREAKS = /[\s\u202a-\u202e\u2066-\u2069]+/g;
const UNWANTED = /^(mutes?|muted|blocks?|blocked|ignored?|spam|spammers?)([ _-]?(lists?|people|users|accounts))?$/i;

/** What somebody wrote as a name, on one line. Null when there is nothing to see. */
export function readName(value: unknown): string | null {
  if (cleanText(value) === "") return null;
  return [...String(value).replace(BREAKS, " ").trim()].slice(0, MAX_NAME).join("");
}

/** The newest version of every set of one author. */
export function currentSets(events: readonly NostrEvent[]): NostrEvent[] {
  const sets = new Map<string, NostrEvent>();
  for (const event of events) {
    if (event.kind !== CONTACT_KIND.set) continue;
    const d = tagValue(event, "d") ?? "";
    const known = sets.get(d);
    if (!known || event.created_at > known.created_at || (event.created_at === known.created_at && event.id < known.id)) sets.set(d, event);
  }
  return [...sets.values()];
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
    return pubkey ? [{ pubkey, petname: readName(petname) }] : [];
  });
