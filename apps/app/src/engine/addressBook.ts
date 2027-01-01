import { batch, signal } from "@preact/signals-core";
import type { Identifier } from "@vextr/core";
import { formatNumber, loadNumberPlans, type NumberPlans } from "@/model/phoneNumbers";
import { fail, done } from "@/model/outcome";
import type { AddressBook, Device } from "./device/device";
import { ownCountry, telIdentifier } from "./phoneNumbers";
import type { State } from "./state";
import { rowId } from "./storage/tables";
import { readCards } from "./vcf";

/** Brings saved numbers in: from the phone, from a file, or typed. */
export function createAddressBook(state: State, device: Device) {
  const { tables, settings, identities } = state;
  const isLoading = signal(false);
  const pictures = signal<ReadonlyMap<string, string> | null>(null);

  const read = (typed: string, plans: NumberPlans) => plans.readPersonal(typed, ownCountry(state, device, plans));

  function add(cards: AddressBook["people"], plans: NumberPlans, mode: "import" | "book" | "pictures" = "import"): number {
    const mine = new Set(identities.peek().map(({ identifier }) => identifier));
    const found = new Map<Identifier, { name: string; picture: string | undefined }>();
    for (const { name, numbers, picture } of cards) {
      for (const typed of numbers) {
        const number = read(typed, plans);
        const identifier = number && telIdentifier(number);
        if (!identifier || mine.has(identifier)) continue;
        found.set(identifier, { name: name || formatNumber(number), picture });
      }
    }
    batch(() => {
      const images = new Map<string, string>();
      for (const [identifier, { name, picture }] of found) {
        const id = rowId(identifier);
        if (picture) images.set(id, picture);
        if (mode !== "pictures" && tables.contact.get(id)?.name !== name) tables.contact.put(id, { identifier, name });
      }
      if (mode !== "import") pictures.value = images;
    });
    return found.size;
  }

  async function readBook(load: () => Promise<AddressBook | null>) {
    isLoading.value = true;
    const [book, plans] = await Promise.all([load().catch(() => null), loadNumberPlans()]);
    batch(() => {
      isLoading.value = false;
      settings.local.set("contactAccess", book ? (book.limited ? "limited" : "all") : "denied");
      if (book && plans) add(book.people, plans, "book");
      else pictures.value = null;
    });
  }

  const readContacts = () => {
    const { contacts } = device;
    if (contacts) void readBook(contacts.read);
  };

  return {
    pictures,
    isLoading,
    read: readContacts,
    /** After a no, the settings of the system are the only place to allow it. */
    async readIfAllowedNow() {
      const access = settings.local.get("contactAccess");
      const { contacts } = device;
      if (!contacts || !access || isLoading.peek() || !device.isActive()) return;
      const permission = await contacts.access().catch(() => "denied");
      if (permission !== "allowed" && permission !== "limited") {
        pictures.value = null;
        return;
      }
      if (access === "denied") return readContacts();
      // Refresh thumbnails without importing new numbers or changing names.
      if (permission === "allowed" && pictures.peek()) return;
      const [book, plans] = await Promise.all([contacts.read(false).catch(() => null), loadNumberPlans()]);
      if (book && plans) add(book.people, plans, "pictures");
      else pictures.value = null;
    },
    choose() {
      const { contacts } = device;
      if (contacts) void readBook(async () => (await contacts.choose(), contacts.read()));
    },
    async importFile(vcf: string) {
      const cards = readCards(vcf);
      if (!cards) return fail("unreadable file");
      const plans = await loadNumberPlans();
      if (!plans) return fail("offline");
      if (add(cards, plans) === 0) return fail("no numbers");
      settings.local.set("contactAccess", "imported");
      return done;
    },
    /** One number per line, with an optional name after a comma. */
    async type(lines: string) {
      const plans = await loadNumberPlans();
      if (!plans) return fail("offline");
      const typed = lines.split("\n").flatMap((line) => {
        const [number = "", ...name] = line.split(",");
        return number.trim() ? [{ name: name.join(",").trim(), numbers: [number.trim()] }] : [];
      });
      const wrong = typed.flatMap(({ numbers }) => numbers.filter((number) => !read(number, plans)));
      if (wrong.length > 0) return { ok: false, reason: "invalid numbers", numbers: wrong } as const;
      add(typed, plans);
      settings.local.set("contactAccess", "imported");
      return done;
    },
  };
}
export type AddressBooks = ReturnType<typeof createAddressBook>;
