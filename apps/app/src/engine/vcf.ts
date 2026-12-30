export type Card = { readonly name: string; readonly numbers: readonly string[] };

/** The names and numbers in a .vcf file, versions 2.1 to 4.0. Null when it is not one. */
export function readCards(vcf: string): readonly Card[] | null {
  if (!/^BEGIN:VCARD/im.test(vcf)) return null;
  // Long lines go on after a line break: with a space, or after "=" in the old encoding. A photo may end with "=", too.
  const lines = vcf
    .replace(/\r\n?/g, "\n")
    .replace(/\n[ \t]/g, "")
    .replace(/^[^:\n]*quoted-printable[^:\n]*:(?:.*=\n)+/gim, (long) => long.replace(/=\n/g, ""))
    .split("\n");
  const cards: Card[] = [];
  let properties: Property[] = [];
  for (const line of lines) {
    const property = readProperty(line);
    if (property?.name === "BEGIN") properties = [];
    else if (property?.name === "END") cards.push(cardOf(properties));
    else if (property) properties.push(property);
  }
  return cards;
}

type Property = { readonly name: string; readonly value: string };

function readProperty(line: string): Property | null {
  // `item1.TEL;TYPE="cell,voice":+420…`
  const [, name, parameters = "", value = ""] = /^(?:[\w-]+\.)?([\w-]+)((?:;(?:"[^"]*"|[^":])*)?):(.*)$/.exec(line) ?? [];
  if (!name) return null;
  const isQuoted = /quoted-printable/i.test(parameters);
  return { name: name.toUpperCase(), value: isQuoted ? readQuotedPrintable(value) : value };
}

function readQuotedPrintable(text: string): string {
  try {
    return decodeURIComponent(text.replace(/%/g, "%25").replace(/=([0-9A-F]{2})/gi, "%$1"));
  } catch {
    return text;
  }
}

function cardOf(properties: readonly Property[]): Card {
  const valueOf = (name: string) => properties.find((property) => property.name === name)?.value;
  const [family, given] = (valueOf("N") ?? "").split(/(?<!\\);/);
  const name = valueOf("FN")?.trim() || [given, family].filter(Boolean).join(" ");
  return {
    name: name.replace(/\\n/gi, " ").replace(/\\(.)/g, "$1").trim(),
    numbers: properties.flatMap((property) => (property.name === "TEL" ? [property.value.replace(/^tel:/i, "")] : [])),
  };
}
