import { icon } from "./art/draw";
import { avatar, cast } from "./art/people";
import * as scenes from "./art/scenes";
import { lamp } from "./art/stall";
import { server } from "./art/things";
import { addressOf, type Assets, card, document, each, heading, openApp } from "./parts";
import { source } from "./site";
import type { Language, Texts } from "./texts";

type Label = { readonly text: string; readonly x: number; readonly y: number };

type Picture = {
  readonly art: string;
  /** The paper on the wall. */
  readonly paper: number;
  readonly about: string;
  readonly labels?: readonly Label[];
  readonly height?: number;
  readonly look?: string;
  readonly behind?: string;
};

const percent = (part: number, whole: number) => `${((part / whole) * 100).toFixed(1)}%`;

const picture = ({ art, paper, about, labels = [], height = scenes.HEIGHT, look = "", behind = "" }: Picture) =>
  `<div class="picture wall paper${paper} ${look}" role="img" aria-label="${about}">${behind}<div class="view"><svg viewBox="0 0 ${scenes.WIDTH} ${height}">${art}</svg>${each(labels, ({ text, x, y }) => `<span class="name" style="left:${percent(x, scenes.WIDTH)};top:${percent(y, height)}">${text}</span>`)}</div></div>`;

const frame = (view: string, title: string, text: string) => `<div class="frame">${view}<div class="caption"><h3>${title}</h3>${text}</div></div>`;

const title = (text: string, below = "") => `<div class="title">${heading(text)}${below && `<p class="quiet">${below}</p>`}</div>`;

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
    frame(picture({ art, paper, labels, about: way.picture }), way.title, `<p>${way.text}</p><p class="leaves"><b>${leaves}</b>${way.leaves}</p>`),
  )}</div></section>`;
};

const route = (t: Texts) => {
  const { share, post, read, number, ...words } = t.network.route;
  const { you, eva } = t.people;
  const offer = card(t, { who: cast.friend, connection: t.connections.eva, side: "sells", kind: "bitcoin" });
  return `<section>${title(words.title, words.text)}<div class="frames">
${frame(picture({ art: scenes.share, height: scenes.TALL, paper: 6, about: share.picture, labels: [{ text: you, x: 66, y: 52 }, { text: eva, x: 180, y: 28 }] }), share.title, `<p>${share.text}</p>`)}
${frame(picture({ art: scenes.post, height: scenes.TALL, paper: 5, about: post.picture, labels: [{ text: t.network.relay, x: 287, y: 94 }] }), post.title, `<p>${post.text}</p>`)}
${frame(`<div class="opened-offer">${picture({ art: scenes.read, height: scenes.TALL, paper: 0, about: read.picture, labels: [{ text: you, x: 262, y: 22 }] })}${offer}</div>`, read.title, `<p>${read.text}</p>`)}
</div>
<div class="panel"><div class="words"><h3>${number.title}</h3><p>${number.text}</p><p>${number.limit}</p><p>${limitsLink(t)}</p></div>${picture({
    art: scenes.halves,
    height: scenes.TALLEST,
    paper: 1,
    about: number.picture,
    labels: [
      { text: t.servers.directory, x: 56, y: 18 },
      { text: t.servers.directory, x: 304, y: 18 },
      { text: you, x: 72, y: 196 },
    ],
  })}</div></section>`;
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
  return `<section>${title(words.title)}<div class="frames two">${frame(picture({ art: scenes.hidden, paper: 7, about: words.beforePicture }), words.beforeTitle, `<p>${words.before}</p>`)}${frame(picture({ art: scenes.revealed, paper: 7, about: words.afterPicture, look: "open", behind: `<div class="lamp">${lamp}</div>` }), words.afterTitle, `<p>${words.after}</p>`)}</div></section>`;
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
${route(t)}
${places(t)}
${reveal(t)}
${limits(t)}
${standards(t)}
<section class="leave">${openApp(language, t.nav.openApp, "main")}<a class="button tiled" href="${addressOf(language, "front")}">${network.back}</a></section>
`,
  });
};
