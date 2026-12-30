import { batch, signal } from "@preact/signals-core";
import type { Identifier } from "@vextr/core";
import { fail, done } from "@/model/outcome";
import type { AddressBook, Device } from "./device/device";
import { formatNumber, readNumber } from "./phoneNumbers";
import type { State } from "./state";
import { rowId } from "./storage/tables";
import { readCards, type Card } from "./vcf";

/** Brings saved numbers in: from the phone, from a file, or typed. */
export function createAddressBook({ tables, settings, identities }: State, device: Device) {
  const isLoading = signal(false);

  /** Says how many numbers can be used. */
  function add(cards: readonly Card[]): number {
    const mine = new Set(identities.peek().map(({ identifier }) => identifier));
    const found = new Map<Identifier, string>();
    for (const { name, numbers } of cards) {
      for (const typed of numbers) {
        const identifier = readNumber(typed, device.callingCode);
        if (identifier && !mine.has(identifier)) found.set(identifier, name || formatNumber(identifier.slice("tel:".length)));
      }
    }
    batch(() => {
      for (const [identifier, name] of found) {
        const known = tables.contact.get(rowId(identifier));
        if (known?.name !== name) tables.contact.put(rowId(identifier), { identifier, name });
      }
    });
    return found.size;
  }

  async function read(load: () => Promise<AddressBook | null>) {
    isLoading.value = true;
    const book = await load().catch(() => null);
    batch(() => {
      isLoading.value = false;
      settings.local.set("contactAccess", book ? (book.limited ? "limited" : "all") : "denied");
      if (book) add(book.people);
    });
  }

  return {
    isLoading,
    read() {
      const { contacts } = device;
      if (contacts) void read(contacts.read);
    },
    choose() {
      const { contacts } = device;
      if (contacts) void read(async () => (await contacts.choose(), contacts.read()));
    },
    importFile(vcf: string) {
      const cards = readCards(vcf);
      if (!cards) return fail("unreadable file");
      if (add(cards) === 0) return fail("no numbers");
      settings.local.set("contactAccess", "imported");
      return done;
    },
    /** One number per line, with an optional name after a comma. */
    type(lines: string) {
      const typed = lines.split("\n").flatMap((line) => {
        const [number = "", ...name] = line.split(",");
        return number.trim() ? [{ name: name.join(",").trim(), numbers: [number.trim()] }] : [];
      });
      const wrong = typed.flatMap(({ numbers }) => numbers.filter((number) => !readNumber(number, device.callingCode)));
      if (wrong.length > 0) return { ok: false, reason: "invalid numbers", numbers: wrong } as const;
      add(typed);
      settings.local.set("contactAccess", "imported");
      return done;
    },
  };
}
export type AddressBooks = ReturnType<typeof createAddressBook>;
