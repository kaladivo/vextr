import type { TelIdentifier } from "@vextr/core";
import type { Country } from "@vextr/phone-numbers";
import type { NumberPlans } from "@/model/phoneNumbers";
import type { Device } from "./device/device";
import type { State } from "./state";

/** Of a number that was read with the number plans, also as `formatNumber` writes it. */
export const telIdentifier = (number: string): TelIdentifier => `tel:+${number.replace(/\D/g, "")}`;

/** Of my confirmed number, or else of this device. Vextr starts in Czechia, so that is the guess when neither tells. */
export function ownCountry({ tables, settings }: State, { region }: Device, { countryOf, isCountry }: NumberPlans): Country {
  const mine = tables.identity.get(settings.shared.get("mainPhone") ?? "")?.identifier;
  return countryOf(mine ?? "") ?? (isCountry(region) ? region : "CZ");
}
