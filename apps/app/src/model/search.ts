const DIACRITICS = /[\u0300-\u036f]/g;

export function plainText(text: string): string {
  return text.normalize("NFD").replace(DIACRITICS, "").toLowerCase();
}

/** Every word has to appear somewhere. "zizkov kolo" finds "Kolo, Žižkov". An empty search finds everything. */
export function matches(search: string, texts: readonly string[]): boolean {
  const words = plainText(search).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = plainText(texts.join(" "));
  return words.every((word) => haystack.includes(word));
}
