import { icon } from "./art/draw";
import { avatar, cast } from "./art/people";
import * as scenes from "./art/scenes";
import { lamp } from "./art/stall";
import { server } from "./art/things";
import { journeyPicture } from "./friends";
import { addressOf, type Assets, document, each, frame, heading, openApp, picture, title } from "./parts";
import { source } from "./site";
import type { Language, Texts } from "./texts";

type Scene = Omit<Parameters<typeof picture>[0], "width" | "height">;

const scene = (one: Scene) => picture({ width: scenes.WIDTH, height: scenes.HEIGHT, ...one });

const limitsLink = (t: Texts) => `<a href="#limits">${t.network.limitsLink}</a>`;

const ways = (t: Texts) => {
  const { code, nostr, phone, leaves, ...words } = t.network.ways;
  const you = { text: t.people.you, x: 84, y: 24 };
  const list = [
    [code, scenes.byCode, 0, [you, { text: t.people.eva, x: 276, y: 24 }]],
    [nostr, scenes.byFollows, 3, [{ ...you, y: 36 }]],
    [phone, scenes.byPhone, 2, [{ ...you, x: 74, y: 28 }]],
  ] as const;
  return `<section class="first">${title(words.title, `${words.text} ${limitsLink(t)}`)}<div class="frames">${each(list, ([way, art, paper, labels]) =>
    frame(scene({ art, paper, labels, about: way.picture }), way.title, `<p>${way.text}</p><p class="leaves"><b>${leaves}</b>${way.leaves}</p>`),
  )}</div></section>`;
};

const route = (language: Language, t: Texts) => {
  const { route: words } = t.network;
  return `<section class="shortly"><div class="panel"><div class="words">${heading(words.title)}<p>${words.text}</p><a class="further" href="${addressOf(language, "friends")}">${words.more}</a></div>${journeyPicture(t)}</div></section>`;
};

const phone = `<svg viewBox="0 0 92 92" aria-hidden="true"><rect x="19" width="54" height="92" rx="10" fill="#141414"/><rect x="23" y="4" width="46" height="84" rx="7" fill="#FDE7BE"/><svg x="25" y="24" width="42" height="42" viewBox="0 0 48 48">${avatar(cast.you)}</svg></svg>`;

const places = (t: Texts) => {
  const { places: words } = t.network;
  const label = (text: string) => `<p class="strong">${text}</p>`;
  const list = [
    ["home", phone, words.device],
    ["", server("#5AAAA7", "#378486", "retry"), words.sync],
    ["", server("#6C9BCB", "#4A78AB", "nodes"), words.relays],
    ["", server("#8FA85A", "#5F7A33", "picture"), words.photos],
    ["", server("#D9A441", "#A87A26", "bitcoin"), words.prices],
    ["asks", server("#C26A8B", "#9A4568", "bell"), words.push, label(words.pushOnly)],
    ["asked", server("#B5A58A", "#8A7A60", "send"), words.waker],
    ["asks", server("#5AAAA7", "#378486", "check"), words.verifier, label(words.optional)],
    ["asked", server("#B5A58A", "#8A7A60", "message"), words.sms, label(words.phoneOnly)],
    ["", server("#D27A60", "#A34630", "doc") + server("#A67DBB", "#875F9C", "doc"), words.directories],
  ] as const;
  const show = ([look, view, { title: name, holds, sees, cannot }, above = ""]: (typeof list)[number]) =>
    `<li class="${look}">${above}<div class="spot">${view}</div><h3>${name}</h3><dl><div><dt>${words.holds}</dt><dd>${holds}</dd></div><div><dt>${words.sees}</dt><dd>${sees}</dd></div><div><dt>${words.cannot}</dt><dd>${cannot}</dd></div></dl></li>`;
  return `<section id="places">${title(words.title, words.text)}<ul class="places">${each(list, show)}</ul></section>`;
};

const reveal = (t: Texts) => {
  const { reveal: words } = t.network;
  return `<section>${title(words.title)}<div class="frames two">${frame(scene({ art: scenes.hidden, paper: 7, about: words.beforePicture }), words.beforeTitle, `<p>${words.before}</p>`)}${frame(scene({ art: scenes.revealed, paper: 7, about: words.afterPicture, look: "open", behind: `<div class="lamp">${lamp}</div>` }), words.afterTitle, `<p>${words.after}</p>`)}</div></section>`;
};

const limits = (t: Texts) => {
  const { limits: words } = t.network;
  return `<section id="limits"><div class="fact limits"><h2>${icon("alert")}${words.title}</h2><p class="big">${words.operator}</p><p>${words.early}</p></div></section>`;
};

const standards = (t: Texts) => {
  const { standards: words } = t.network;
  const list = [
    ["Nostr", words.nostr],
    ["Evolu", words.evolu],
    ["Blossom", words.blossom],
    ["VOPRF", words.voprf],
  ] as const;
  return `<section>${title(words.title)}<dl class="standards">${each(list, ([name, text]) => `<div><dt>${name}</dt><dd>${text}</dd></div>`)}</dl><p class="quiet">${words.sameServers}</p><div class="buttons"><a class="button tiled" href="${source.code}">${t.open.code}</a><a class="button tiled" href="${source.protocol}">${t.open.protocol}</a><a class="button tiled" href="${source.ownServer}">${t.open.ownServer}</a></div></section>`;
};

export const networkPage = (language: Language, t: Texts, assets: Assets) => {
  const { network } = t;
  const name = `${network.title} · Vextr`;
  return document(language, t, assets, {
    place: "network",
    title: name,
    description: network.description,
    shareTitle: name,
    shareDescription: network.description,
    main: `<div class="pitch explained"><div><h1>${network.title}</h1></div><p class="lead">${network.lead}</p></div>
${ways(t)}
${route(language, t)}
${places(t)}
${reveal(t)}
${limits(t)}
${standards(t)}
<section class="leave">${openApp(language, t.nav.openApp, "main")}<a class="button tiled" href="${addressOf(language, "front")}">${network.back}</a></section>
`,
  });
};
