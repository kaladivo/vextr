import { file as inRepository, site } from "../src/site";

const dist = `${import.meta.dir}/../dist`;
const problems: string[] = [];
const expect = (isRight: boolean, problem: string) => isRight || problems.push(problem);

const files = new Set(new Bun.Glob("**/*").scanSync(dist));
const idsIn = (html: string) => [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
/** The way GitHub names the headings of a document. */
const headingsIn = (markdown: string) =>
  [...markdown.matchAll(/^#+ (.+)$/gm)].map(([, text = ""]) => text.toLowerCase().replace(/[^\p{L}\d\s-]/gu, "").replace(/ /g, "-"));
const isInRepository = async (link: string) => {
  const [path = "", heading] = link.slice(inRepository("").length).split("#");
  const target = Bun.file(`${import.meta.dir}/../../../${path}`);
  return (await target.exists()) && (!heading || headingsIn(await target.text()).includes(heading));
};
const pages = [...files].filter((file) => file.endsWith(".html"));
expect(pages.length === 10, `Expected 10 pages, found ${pages.length}`);

for (const page of pages) {
  const html = await Bun.file(`${dist}/${page}`).text();
  const tags = html.match(/<[a-z][^>]*>/g) ?? [];
  const ids = idsIn(html);

  expect(new Set(ids).size === ids.length, `${page}: an id is used twice`);
  expect(!/ style=| on[a-z]+=|<style/.test(tags.join("")), `${page}: the security policy blocks inline styles and handlers`);

  for (const tag of tags) {
    const [, target] = tag.match(/ (?:href|src|content)="([^"]+)"/) ?? [];
    if (!target || !/^(?:\/|https?:)/.test(target)) continue;
    const { origin, pathname, hash } = new URL(target, `${site}/${page}`);
    if (origin !== site) {
      expect(tag.startsWith("<a "), `${page}: loads ${target} from elsewhere`);
      if (target.startsWith(inRepository(""))) expect(await isInRepository(target), `${page}: ${target} is not in the repository`);
      continue;
    }
    const file = (pathname.endsWith("/") ? `${pathname}index.html` : pathname).slice(1);
    expect(files.has(file), `${page}: ${target} is missing`);
    if (hash && files.has(file))
      expect(idsIn(await Bun.file(`${dist}/${file}`).text()).includes(hash.slice(1)), `${page}: nothing has the id ${target}`);
  }
}

for (const problem of problems) console.error(problem);
if (problems.length > 0) process.exit(1);
console.log(`${pages.length} pages are fine`);
