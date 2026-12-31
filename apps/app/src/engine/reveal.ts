import { computed, effect } from "@preact/signals-core";
import {
  checkReveal,
  createLocalSigner,
  SignerError,
  toNpub,
  unixNow,
  type Identifier,
  type NostrIdentifier,
  type RevealValues,
  type TelIdentifier,
} from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import type { MyDetails, Reveal, RevealedPerson, RevealField } from "@/model/reveal";
import type { RevealSource } from "./chats";
import type { ChatsState, OpenChat } from "./chatsState";
import { hashNameOf, type Directories } from "./directories";
import type { Nostr } from "./nostr";
import { formatNumber } from "@/model/phoneNumbers";
import { fromDataUri, type Photos } from "./photos";
import { createLoop, remember } from "./reactive";
import type { State } from "./state";
import type { StoredPicture } from "./storage/tables";

/** A field that was asked for and is empty in my account. */
export class NotSet extends Error {}

/** What I can show about myself, and what others showed me. */
export function createReveal(state: State, { chats }: ChatsState, directories: Directories, nostr: Nostr, photos: Photos) {
  const { settings, config, attestations, attesters, keys } = state;

  const myPhone = computed(() => {
    const phones = attestations.value.filter(({ identifier }) => identifier.startsWith("tel:"));
    return phones.find(({ identifier }) => identifier === mainPhone.value) ?? phones[0] ?? null;
  });
  const mainPhone = computed(() => state.identities.value.find(({ id }) => id === settings.shared.get("mainPhone"))?.identifier);

  const details = computed((): MyDetails => {
    const picture = settings.shared.get("photo");
    const mine = nostr.identity.value;
    return {
      name: settings.shared.get("name"),
      photo: picture && photos.photoFrom("me", picture),
      phone: myPhone.value && formatNumber(numberIn(myPhone.value.identifier)),
      npub: mine && toNpub(mine.identifier.slice("nostr:".length)),
    };
  });

  const source: RevealSource = {
    async values(fields) {
      if (isMissing(fields)) throw new NotSet();
      const picture = fields.includes("photo") ? settings.shared.get("photo") : null;
      return {
        name: fields.includes("name") ? settings.shared.get("name") : null,
        photo: picture && (await sendPicture(picture)),
        phone: fields.includes("phone") ? ((myPhone.value?.identifier as TelIdentifier | undefined) ?? null) : null,
        npub: fields.includes("npub") ? ((nostr.identity.value?.identifier as NostrIdentifier | undefined) ?? null) : null,
      };
    },
    async signers({ phone, npub }) {
      if (npub && !nostr.signer.value) throw new SignerError("unreachable", "No signer on this device");
      return [
        ...(phone ? [createLocalSigner(secp, keys.discovery(phone).sk)] : []),
        ...(npub && nostr.signer.value ? [nostr.signer.value] : []),
      ];
    },
    attestation: ({ phone }: RevealValues) => attestations.value.find(({ identifier }) => identifier === phone)?.attestation.event ?? null,
  };

  /** Encrypted again for every person, so that a server cannot tell that two of them got the same picture. */
  const sendPicture = ({ uri, ...about }: StoredPicture) => photos.send(fromDataUri(uri), { ...about, mimeType: mimeTypeOf(uri) });

  const isMissing = (fields: readonly RevealField[]) => fields.some((field) => details.value[field] === null);

  // Theirs

  /** Checked once for each state of a chat. */
  const checked = remember(({ me, pair, isAuthor, state: { reveal } }: OpenChat) =>
    reveal.received.map((answer) => ({
      values: answer.reveal.values,
      check: checkReveal(secp, me, isAuthor ? pair.request : pair.offer, answer, attesters, unixNow()),
    })),
  );

  /** Another domain of the verifier gives another hash. */
  const hashKeyOf = (number: TelIdentifier) => `${hashNameOf(config.verifier)} ${number}`;

  /** What was shown last wins. `identifiers` are only the proven ones, because everybody can claim the number of a friend of mine. */
  function theirsOf(chat: OpenChat): (RevealedPerson & { readonly identifiers: readonly Identifier[] }) | null {
    const answers = checked(chat);
    if (answers.length === 0) return null;
    const revealed = settings.local.get("revealed") ?? {};
    const last = <Field extends RevealField>(field: Field) => answers.findLast(({ values }) => values[field] !== null);
    const [phone, npub] = [last("phone"), last("npub")];
    const photo = last("photo")?.values.photo;
    const [number, profile] = [phone?.values.phone, npub?.values.npub];
    const isPhoneProven = number != null && phone?.check.phone != null && revealed[hashKeyOf(number)] === phone.check.phone.hash;
    const isNpubProven = npub?.check.npub ?? false;
    return {
      name: last("name")?.values.name ?? null,
      photo: photo ? photos.photoOf(photo) : null,
      phone: number ? { number: formatNumber(numberIn(number)), verified: isPhoneProven } : null,
      npub: profile ? { npub: toNpub(profile.slice("nostr:".length)), verified: isNpubProven } : null,
      identifiers: [isPhoneProven ? number : null, isNpubProven ? profile : null].flatMap((identifier) => identifier ?? []),
    };
  }

  /** A proof is complete only when the verifier gives the same hash for the number. */
  const verifying = createLoop(async () => {
    const revealed = settings.local.get("revealed") ?? {};
    for (const chat of chats.value.values()) {
      if (chat.state.reveal.received.length === 0) continue;
      for (const { values, check } of checked(chat)) {
        if (!values.phone || !check.phone || revealed[hashKeyOf(values.phone)]) continue;
        const hash = await directories.hashOf(values.phone);
        if (hash) settings.local.set("revealed", { ...settings.local.get("revealed"), [hashKeyOf(values.phone)]: hash });
      }
    }
    return true;
  }, { retry: 30_000 });

  /** Also when they have not answered yet. Not when I removed them, even if I still have the number. */
  function isAdded(identifier: Identifier) {
    const person = state.peopleByIdentifier.value.get(identifier);
    return person !== undefined && (person.friend !== null || !state.friends.value.some((friend) => friend.identifier === identifier));
  }

  function friendshipOf(theirs: { readonly identifiers: readonly Identifier[] } | null): Reveal["friendship"] {
    if (!theirs) return "not yet";
    if (theirs.identifiers.length === 0) return "needs phone or npub";
    return theirs.identifiers.some(isAdded) ? "friends" : "possible";
  }

  return {
    source,
    details,
    isMissing,
    theirsOf,
    friendshipOf,
    start: () =>
      effect(() => {
        void [chats.value, attestations.value];
        verifying.wake();
      }),
    stop: () => verifying.stop(),
  };
}
export type Reveals = ReturnType<typeof createReveal>;

const numberIn = (identifier: string) => identifier.slice("tel:".length);
const mimeTypeOf = (uri: string) => uri.slice("data:".length, uri.indexOf(";"));
