const entities: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

const escape = (text: string) => text.replace(/[&<>"]/g, (sign) => entities[sign] ?? sign);

/** One-letter words never end a line, and amounts, steps and standards never break. */
const bind = (text: string) =>
  text
    .replace(/(?<=^|[\s(„“])([aikosuvzAIKOSUVZ]) /g, "$1\u00A0")
    .replace(/(\d) (?=\d{3}|%|€|Kč|days|dní)/g, "$1\u00A0")
    .replace(/(step|kroku) (?=\d)/g, "$1\u00A0")
    .replace(/, (velikost|veľkosť|size) L/g, ", $1\u00A0L")
    .replace(/\b(NIP|BIP|AES|256)-/g, "$1\u2011")
    .replace(/sign-up/g, "sign\u2011up");

/** Texts as they stand in the page. */
export const typeset = <T extends object>(texts: T): T =>
  Object.fromEntries(
    Object.entries(texts).map(([key, value]) => [key, typeof value === "string" ? escape(bind(value)) : typeset(value)]),
  ) as T;

/**
 * The content security policy allows no inline styles. Templates write them where they belong, and this moves them into
 * classes at the end of the style sheet.
 */
export class InlineStyles {
  readonly #names = new Map<string, string>();

  extract(html: string) {
    return html.replace(/<[a-z][^>]* style="[^>]*>/g, (tag) => {
      const style = tag.match(/ style="([^"]*)"/)?.[1] ?? "";
      const name = this.#names.get(style) ?? `s${this.#names.size}`;
      this.#names.set(style, name);
      const bare = tag.replace(/ style="[^"]*"/, "");
      return / class="/.test(bare) ? bare.replace(/ class="/, ` class="${name} `) : bare.replace(/^<\w+/, `$& class="${name}"`);
    });
  }

  get css() {
    return [...this.#names].map(([style, name]) => `:root .${name}{${style}}`).join("\n");
  }
}
