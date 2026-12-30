const CALLING_CODES: Readonly<Record<string, string>> = {
  AT: "43", BE: "32", BG: "359", CH: "41", CZ: "420", DE: "49", DK: "45", ES: "34", FR: "33", GB: "44", HR: "385",
  HU: "36", IE: "353", IT: "39", NL: "31", NO: "47", PL: "48", PT: "351", RO: "40", SE: "46", SI: "386", SK: "421",
  UA: "380", US: "1",
};

/** Vextr starts in the Czech Republic, so that is the guess for a device that does not tell. */
export const callingCodeOf = (region: string | null | undefined) => CALLING_CODES[region ?? ""] ?? "420";
