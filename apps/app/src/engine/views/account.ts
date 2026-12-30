import { signal } from "@preact/signals-core";
import { MAX_NAME, rootToPhrase, toNpub } from "@vextr/core";
import type { About, AccountModel, Me, Notifications } from "@/model/account";
import { noFilters } from "@/model/filters";
import { sorted } from "@/model/list";
import { done, fail, succeed } from "@/model/outcome";
import type { Parts } from "../parts";
import { formatNumber } from "../phoneNumbers";
import { useValue, view } from "../reactive";
import type { Session } from "../session";
import { preferencesOf } from "../settings";

const WORDS = 12;
const WORDS_TO_CHECK = 3;

export function createAccount(parts: Parts, session: Session) {
  const { state, photos, nostr, notices, device, discovery } = parts;
  const { settings, tables, identities, attestations } = state;

  const me = view((): Me => {
    const picture = settings.shared.get("photo");
    const verified = new Set(attestations.value.map(({ identifier }) => identifier));
    const phones = sorted(identities.value.filter(({ identifier }) => identifier.startsWith("tel:")), (a, b) => (a.identifier < b.identifier ? -1 : 1));
    const chosen = phones.find(({ id }) => id === settings.shared.get("mainPhone")) ?? phones[0];
    const mine = nostr.identity.value;
    return {
      name: settings.shared.get("name"),
      photo: picture && photos.photoFrom("me", picture),
      phones: phones.map(({ id, identifier }) => ({
        id,
        number: formatNumber(identifier.slice("tel:".length)),
        verified: verified.has(identifier),
        isMain: id === chosen?.id,
      })),
      nostr: mine && {
        npub: toNpub(mine.identifier.slice("nostr:".length)),
        via: settings.shared.get("nostrVia") ?? "signer",
        isReachable: nostr.signer.value !== null,
      },
    };
  });

  const isBackedUp = view(() => settings.shared.get("isBackedUp") ?? false);
  const preferences = view(() => preferencesOf(settings.shared.get("preferences")));
  const notifications = view((): Notifications => {
    const { isOn, types } = notices.chosen();
    const access = notices.access.value;
    return { access, isOn: isOn && access === "allowed", types, canBeLate: device.notifications.canBeLate };
  });

  // The texts of all licences are larger than the rest of the app's own code, so they load when they are looked at.
  const licences = signal<About["licences"]>([]);
  const about = view((): About => ({ version: device.version, licences: licences.value }));
  async function loadLicences() {
    if (licences.peek().length > 0) return;
    const { packages, texts } = (await import("../data/licences.json")) as unknown as LicenceFile;
    licences.value = packages.map(([name, licence, text]) => ({ name, licence, text: texts[text] ?? "" }));
  }

  const phrase = () => {
    const root = state.root.peek();
    return root && rootToPhrase(root).split(" ");
  };

  const model: AccountModel = {
    useMe: () => useValue(me),
    setName(typed) {
      const name = typed.trim();
      if (name.length > MAX_NAME) return fail("too long");
      settings.shared.set("name", name || null);
      return done;
    },
    async setPhoto(picked) {
      const picture = picked ? await photos.toPicture(picked) : succeed(null);
      if (!picture.ok) return picture;
      settings.shared.set("photo", picture.value);
      return done;
    },
    setMainPhone: (id) => settings.shared.set("mainPhone", id),
    removePhone(id) {
      const phone = tables.identity.get(id);
      const attestation = attestations.peek().find(({ identifier }) => identifier === phone?.identifier)?.attestation;
      if (phone && attestation) void discovery.withdraw(phone.identifier, attestation.hash);
      tables.identity.change(id, { removed: true });
      if (settings.shared.get("mainPhone") === id) settings.shared.set("mainPhone", null);
    },

    useBackedUp: () => useValue(isBackedUp),
    async readPhrase() {
      const words = phrase();
      return words ? succeed(words) : fail("unreadable");
    },
    pickWordsToCheck() {
      const positions = new Set<number>();
      while (positions.size < WORDS_TO_CHECK) positions.add(1 + Math.floor(Math.random() * WORDS));
      return sorted(positions, (a, b) => a - b);
    },
    async checkWords(typed) {
      const words = phrase() ?? [];
      const wrong = typed.filter(({ position, word }) => words[position - 1] !== word.trim().toLowerCase());
      if (wrong.length > 0) return { ok: false, reason: "no match", positions: wrong.map(({ position }) => position) };
      settings.shared.set("isBackedUp", true);
      return done;
    },

    useNotifications: () => useValue(notifications),
    setNotifications: async (isOn) => ((await notices.setOn(isOn)) ? done : fail("denied")),
    setNoticeType: notices.setType,

    usePreferences: () => useValue(preferences),
    setPreferences(changes) {
      const next = { ...preferencesOf(settings.shared.get("preferences")), ...changes };
      settings.shared.set("preferences", next);
      const filters = settings.local.get("filters") ?? noFilters(next.currency);
      settings.local.set("filters", { ...filters, price: { ...filters.price, currency: next.currency } });
    },

    useAbout() {
      void loadLicences();
      return useValue(about);
    },
    exportDiagnostics: async () => succeed(diagnosticsOf(parts)),
    deleteAccount: (options) => session.deleteAccount(options?.anyway ?? false),
  };
  return { model };
}

/** Each package with its licence and the place of the text, because many packages share one. */
type LicenceFile = { readonly packages: readonly (readonly [name: string, licence: string, text: number])[]; readonly texts: readonly string[] };

/** Only counts and states. An address that the user added could tell who it is. */
function diagnosticsOf({ device, state, relays, directories, offers, chatsState, posting }: Parts): string {
  const count = (values: Iterable<string>) => {
    const counts = new Map<string, number>();
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
    return [...counts].map(([value, number]) => `${value} ${number}`).join(", ") || "none";
  };
  const database = state.database.peek();
  const lines = {
    version: device.version,
    "relay connections": count(relays.status.peek().map(({ lane, state: connection }) => `${lane} ${connection}`)),
    "sync servers": count(database?.syncRelays.peek().map(({ state: sync }) => sync) ?? []),
    storage: database?.health.peek() ?? "closed",
    directories: count(Object.values(directories.states.peek())),
    people: state.people.peek().length,
    friends: state.friends.peek().length,
    "offers received": offers.received.peek().size,
    "own offers": [...offers.mine.peek().values()].map((own) => `${own.offer.status} ${posting.progressOf(own).sent}/${posting.progressOf(own).total}`).join(", ") || "none",
    chats: chatsState.chats.peek().size,
  };
  return Object.entries(lines).map(([name, value]) => `${name}: ${value}`).join("\n");
}
