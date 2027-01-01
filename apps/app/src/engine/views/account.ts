import { MAX_NAME, rootToRecoveryKey, toNpub } from "@vextr/core";
import type { AccountModel, Me, Notifications } from "@/model/account";
import { noFilters } from "@/model/filters";
import { sorted } from "@/model/list";
import { done, fail, succeed } from "@/model/outcome";
import type { Parts } from "../parts";
import { formatNumber } from "@/model/phoneNumbers";
import { useValue, view } from "../reactive";
import type { Session } from "../session";
import { preferencesOf } from "../settings";

export function createAccount(parts: Parts, session: Session) {
  const { state, photos, nostr, notices, wakes, device } = parts;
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
        isElsewhere: nostr.isElsewhere.value,
      },
    };
  });

  const recoveryKey = view(() => state.root.value && rootToRecoveryKey(state.root.value));
  const isBackedUp = view(() => settings.shared.get("isRecoveryKeySaved") ?? false);
  const preferences = view(() => preferencesOf(settings.shared.get("preferences"), device.linkLanguage));
  const notifications = view((): Notifications => {
    const { isOn, types } = notices.chosen();
    const access = notices.access.value;
    return { access, isOn: isOn && access === "allowed", types, canBeLate: device.notifications.canBeLate };
  });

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
      tables.identity.change(id, { removed: true });
      if (settings.shared.get("mainPhone") === id) settings.shared.set("mainPhone", null);
    },

    useBackedUp: () => useValue(isBackedUp),
    useRecoveryKey: () => useValue(recoveryKey),
    markBackedUp: () => settings.shared.set("isRecoveryKeySaved", true),

    useNotifications: () => useValue(notifications),
    setNotifications: async (isOn) => ((await notices.setOn(isOn)) ? done : fail("denied")),
    setNoticeType: notices.setType,

    useWaking: () => useValue(wakes.waking),
    setWaking: wakes.choose,
    tryWaking: async () => ((await wakes.try()) ? done : fail("nothing arrived")),

    usePreferences: () => useValue(preferences),
    setPreferences(changes) {
      const picked = { ...settings.shared.get("preferences"), ...changes };
      settings.shared.set("preferences", picked);
      const { currency } = preferencesOf(picked);
      const filters = settings.local.get("filters") ?? noFilters(currency);
      settings.local.set("filters", { ...filters, price: { ...filters.price, currency } });
    },

    useAbout: () => ({ version: device.version }),
    exportDiagnostics: async () => succeed(diagnosticsOf(parts)),
    logOut: (options) => session.logOut(options?.anyway ?? false),
    deleteAccount: (options) => session.deleteAccount(options?.anyway ?? false),
  };
  return { model };
}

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
