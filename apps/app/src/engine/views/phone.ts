import { batch, computed } from "@preact/signals-core";
import { isPersonalNumber, telIdentifier } from "@vextr/core";
import { byName, sorted } from "@/model/list";
import { fail, succeed } from "@/model/outcome";
import { COUNTRIES, type ContactRow, type Contacts, type PhoneModel } from "@/model/phone";
import { matches } from "@/model/search";
import type { Parts } from "../parts";
import { formatNumber } from "../phoneNumbers";
import { useValue, view, viewOf } from "../reactive";

export function createPhone({ state, device, directories, addressBook }: Parts) {
  const { tables, settings, people } = state;
  const verification = view(() => directories.verification.value);
  const lookup = view(() => directories.lookup.value);

  /** Left out ones first, then by name. */
  const rows = computed((): readonly ContactRow[] =>
    sorted(
      people.value.flatMap(({ id, name, number, leftOut }) => (number && tables.contact.get(id) ? [{ id, name, number: formatNumber(number), leftOut }] : [])),
      (a, b) => Number(b.leftOut) - Number(a.leftOut) || byName(a, b),
    ),
  );

  const contactsOf = viewOf((search: string): Contacts => {
    const access = settings.local.get("contactAccess");
    if (addressBook.isLoading.value) return { state: "loading" };
    if (rows.value.length > 0) {
      return {
        state: "ready",
        limited: access === "limited",
        rows: rows.value.filter(({ name, number }) => matches(search, [name, number, number.replace(/\s/g, "")])),
        selected: rows.value.filter(({ leftOut }) => !leftOut).length,
        total: rows.value.length,
      };
    }
    if (!device.contacts) return { state: "no address book" };
    if (access === null) return { state: "not asked" };
    return { state: access === "denied" ? "denied" : "none found" };
  });

  const model: PhoneModel = {
    useVerification: () => useValue(verification),
    checkNumber(country, typed) {
      const callingCode = COUNTRIES.find(({ id }) => id === country)?.callingCode.slice(1);
      const identifier = telIdentifier(typed, callingCode);
      if (!identifier) return fail("invalid number");
      const number = identifier.slice("tel:".length);
      if (!COUNTRIES.some((known) => number.startsWith(known.callingCode))) return fail("country not supported");
      return isPersonalNumber(identifier) ? succeed(formatNumber(number)) : fail("invalid number");
    },
    sendCode: (number) => void directories.sendCode(number),
    sendCodeAgain() {
      const verifying = settings.local.get("verifying");
      if (verifying) void directories.sendCode(verifying.number);
    },
    confirmCode: (code) => void directories.confirmCode(code.trim()),
    changeNumber: directories.forgetVerification,

    useContacts: (search) => useValue(contactsOf(search)),
    readContacts: addressBook.read,
    chooseContacts: addressBook.choose,
    importContacts: addressBook.importFile,
    typeContacts: addressBook.type,
    leaveOut(contacts, leftOut) {
      const ids = contacts === "everyone" ? rows.peek().map(({ id }) => id) : contacts;
      batch(() => {
        for (const id of ids) if ((tables.contact.get(id)?.leftOut ?? false) !== leftOut) tables.contact.change(id, { leftOut });
      });
    },

    useLookup: () => useValue(lookup),
    startLookup: directories.startLookup,
    retryLookup: directories.startLookup,
  };
  return { model };
}
