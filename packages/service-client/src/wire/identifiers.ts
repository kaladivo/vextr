export const SCHEMES = ["tel", "nostr"] as const;
export type Scheme = (typeof SCHEMES)[number];

const CANONICAL: Record<Scheme, RegExp> = {
  tel: /^tel:\+[1-9]\d{6,14}$/,
  nostr: /^nostr:[0-9a-f]{64}$/,
};

export const isScheme = (value: unknown): value is Scheme =>
  SCHEMES.some((scheme) => scheme === value);

/** The scheme of a canonical identifier, undefined for anything else. */
export const schemeOf = (identifier: string): Scheme | undefined =>
  SCHEMES.find((scheme) => CANONICAL[scheme].test(identifier));

export const valueOf = (identifier: string): string =>
  identifier.slice(identifier.indexOf(":") + 1);
