import { addressOf, type Assets, document, each, heading, headline } from "./parts";
import { app, email, source } from "./site";
import type { Language, Texts } from "./texts";

const withLinks = (text: string) =>
  text
    .replace("{email}", `<a href="mailto:${email}">${email}</a>`)
    .replace("{delete}", `<a href="${app}/delete-account">vextr.app/delete-account</a>`);

const chapter = (title: string, ...parts: readonly string[]) =>
  `<section>${heading(title)}${each(parts, (part) => (part.startsWith("<") ? part : `<p>${withLinks(part)}</p>`))}</section>`;

const page = (
  language: Language,
  t: Texts,
  assets: Assets,
  place: "rules" | "privacy",
  { title, description, lead }: Texts["rules" | "policy"],
  chapters: readonly string[],
) =>
  document(language, t, assets, {
    place,
    title: `${title} · Vextr`,
    description,
    shareTitle: `${title} · Vextr`,
    shareDescription: description,
    main: `<article class="policy"><h1>${headline(title)}</h1><p class="lead">${lead}</p>${chapters.join("\n")}<a class="button tiled" href="${addressOf(language, "front")}">${t.network.back}</a></article>`,
  });

export const rulesPage = (language: Language, t: Texts, assets: Assets) => {
  const { list, report, children, contact } = t.rules;
  return page(language, t, assets, "rules", t.rules, [
    chapter(list.title, `<ul>${each(Object.values(list.items), (item) => `<li>${item}</li>`)}</ul>`, list.note),
    chapter(report.title, report.where, report.what, report.undo, report.limits),
    chapter(children.title, children.zero, children.report, children.police),
    chapter(contact.title, contact.text),
  ]);
};

export const privacyPage = (language: Language, t: Texts, assets: Assets) => {
  const { data, device, verifier, sms, relays, sync, photos, push, others, limits, delete: deletion, contact } = t.policy;
  return page(language, t, assets, "privacy", t.policy, [
    chapter(data.title, data.text),
    chapter(device.title, device.text),
    chapter(verifier.title, verifier.text),
    chapter(sms.title, sms.text),
    chapter(relays.title, relays.text, relays.time),
    chapter(sync.title, sync.text),
    chapter(photos.title, photos.text, photos.time),
    chapter(push.title, push.text, push.time),
    chapter(others.title, others.text),
    chapter(limits.title, limits.text, `<p><a href="${source.protocol}">${limits.more}</a></p>`),
    chapter(deletion.title, deletion.text),
    chapter(contact.title, contact.text),
  ]);
};
