import { batch, computed, signal } from "@preact/signals-core";
import { byName, sorted } from "@/model/list";
import { formatNumber, loadNumberPlans, type NumberPlans } from "@/model/phoneNumbers";
import { fail, succeed } from "@/model/outcome";
import type { ContactRow, Contacts, Countries, PhoneModel } from "@/model/phone";
import { matches } from "@/model/search";
import { ownCountry } from "../phoneNumbers";
import type { Parts } from "../parts";
import { useValue, view, viewOf } from "../reactive";

export function createPhone({ state, device, directories, addressBook, friends }: Parts) {
  const { tables, settings, people, peopleById } = state;
  const verification = view(() => directories.verification.value);
  const lookup = view(() => directories.lookup.value);

  const plans = signal<NumberPlans | null>(null);
  const countries = view((): Countries | null => plans.value && { own: ownCountry(state, device, plans.value), all: plans.value.countries, of: plans.value.countryOf });

  /** Left out ones first, then by name. */
  const rows = computed((): readonly ContactRow[] =>
    sorted(
      people.value.flatMap(({ id, name, number, leftOut }) => (number && tables.contact.get(id) ? [{ id, name, number: formatNumber(number), leftOut }] : [])),
      (a, b) => Number(b.leftOut) - Number(a.leftOut) || byName(a, b),
    ),
  );

  const reviewed = computed((): readonly ContactRow[] => {
    const friendRows = people.value.flatMap(({ id, name, number, npub, friend }) =>
      friend ? [{ id, name: name || (npub ?? ""), number: number && formatNumber(number), isFriend: true, leftOut: true }] : [],
    );
    const known = new Set(friendRows.map(({ id }) => id));
    const contacts = rows.value.filter(({ id }) => !known.has(id)).map((row) => ({ ...row, leftOut: true }));
    return [...sorted(friendRows, byName), ...sorted(contacts, byName)];
  });

  const readyWith = (all: readonly ContactRow[], search: string): Contacts => ({
    state: "ready",
    limited: settings.local.get("contactAccess") === "limited",
    rows: all.filter(({ name, number }) => matches(search, [name, number ?? "", number?.replace(/\s/g, "") ?? ""])),
    selected: all.filter(({ leftOut }) => !leftOut).length,
  });
  const reviewOf = viewOf((search: string) => (reviewed.value.length > 0 ? readyWith(reviewed.value, search) : contactsOf(search).value));

  const contactsOf = viewOf((search: string): Contacts => {
    const access = settings.local.get("contactAccess");
    if (addressBook.isLoading.value) return { state: "loading" };
    if (rows.value.length > 0) return readyWith(rows.value, search);
    if (!device.contacts) return { state: "no address book" };
    if (access === null) return { state: "not asked" };
    return { state: access === "denied" ? "denied" : "none found" };
  });

  function leaveOut(contacts: readonly string[], leftOut: boolean) {
    batch(() => {
      for (const id of contacts) if ((tables.contact.get(id)?.leftOut ?? false) !== leftOut) tables.contact.change(id, { leftOut });
    });
  }

  const model: PhoneModel = {
    useVerification: () => useValue(verification),
    useCountries() {
      if (!plans.peek()) void loadNumberPlans().then((loaded) => (plans.value = loaded));
      return useValue(countries);
    },
    async checkNumber(country, typed) {
      const loaded = await loadNumberPlans();
      if (!loaded) return fail("offline");
      const number = loaded.readMobile(typed, country ?? ownCountry(state, device, loaded));
      return number ? succeed(formatNumber(number)) : fail("invalid number");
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
    leaveOut,
    useReview: (search) => useValue(reviewOf(search)),
    finishReview(chosen) {
      const all = reviewed.peek();
      batch(() => {
        for (const { id } of all) {
          const isChosen = chosen.includes(id);
          const friend = peopleById.peek().get(id)?.friend;
          if (friend && !isChosen) friends.remove(friend);
          leaveOut([id], !isChosen);
        }
      });
    },

    useLookup: () => useValue(lookup),
    startLookup: directories.startLookup,
    retryLookup: directories.startLookup,
  };
  return { model };
}
