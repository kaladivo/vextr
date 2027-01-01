import type { Model } from "@/model/model";
import type { BrowserPerson } from "./web";

export async function start(person: BrowserPerson) {
  await person.until("no account", (model) => model.session.useSession().state === "none");
  await person.act((model) => model.session.lookAround());
  await person.until("the rules", (model) => model.session.useSession().state === "rules");
  await person.act((model) => model.session.agreeToRules());
  await person.until("an account", (model) => model.session.useSession().state === "ready");
}

export async function bringPhone(person: BrowserPerson, number: string, contacts: string) {
  await person.act(async (model, value) => {
    const checked = await model.phone.checkNumber("CZ", value);
    if (checked.ok) model.phone.sendCode(checked.value);
  }, number);
  await person.until("a code", (model) => model.phone.useVerification().step === "code");
  await person.act((model) => model.phone.confirmCode("000000"));
  await person.until("a verified number", (model) => model.phone.useVerification().step === "verified");
  await person.act(async (model, value) => {
    await model.phone.typeContacts(value);
    model.phone.startLookup();
  }, contacts);
  await person.until("a lookup", (model) => model.phone.useLookup().state === "finished");
}

/** Gives what is left of the account in this browser. */
export async function logOut({ page }: BrowserPerson) {
  await page.goto(new URL("/account/log-out", page.url()).href);
  await page.getByRole("button", { name: "Odhlásit se" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Odhlásit se" }).click();
  await page.waitForURL("**/welcome", { timeout: 60_000 });
  return page.evaluate(() => localStorage.getItem("vextr.root"));
}

export const offer: Parameters<Model["drafts"]["change"]>[1] = {
  type: "item",
  side: "sell",
  title: "Kolo",
  price: { mode: "amount", amount: "3 500", min: "", max: "", currency: "CZK", per: null, premium: 0 },
  inPerson: true,
  areas: [{ name: "Praha", cell: "u2fkb", distance: 10 }],
  payments: ["cash"],
  audience: { to: "friends of friends", clubs: [] },
};

