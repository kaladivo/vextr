import { site } from "../src/site";

const dist = `${import.meta.dir}/../dist`;
const problems: string[] = [];
const expect = (isRight: boolean, problem: string) => isRight || problems.push(problem);

const files = new Set(new Bun.Glob("**/*").scanSync(dist));
const exists = (path: string) => files.has((path.endsWith("/") ? `${path}index.html` : path).slice(1));
const pages = [...files].filter((file) => file.endsWith(".html"));
expect(pages.length === 4, `Expected 4 pages, found ${pages.length}`);

for (const page of pages) {
  const html = await Bun.file(`${dist}/${page}`).text();
  const tags = html.match(/<[a-z][^>]*>/g) ?? [];
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);

  expect(new Set(ids).size === ids.length, `${page}: an id is used twice`);
  expect(!/ style=| on[a-z]+=|<style/.test(tags.join("")), `${page}: the security policy blocks inline styles and handlers`);

  for (const tag of tags) {
    const [, target] = tag.match(/ (?:href|src|content)="([^"]+)"/) ?? [];
    if (!target) continue;
    if (tag.startsWith("<a ") && target.startsWith("#")) expect(ids.includes(target.slice(1)), `${page}: nothing has the id ${target}`);
    else if (target.startsWith("/")) expect(exists(target), `${page}: ${target} is missing`);
    else if (target.startsWith(`${site}/`)) expect(exists(target.slice(site.length)), `${page}: ${target} is missing`);
    else expect(!/^https?:/.test(target) || tag.startsWith("<a "), `${page}: loads ${target} from elsewhere`);
  }
}

for (const problem of problems) console.error(problem);
if (problems.length > 0) process.exit(1);
console.log(`${pages.length} pages are fine`);
