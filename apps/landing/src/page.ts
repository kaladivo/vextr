import type { Look } from "../../app/src/ui/people/look";
import type { IconName } from "../../app/src/ui/icons";
import { crowd, crowdPicture, friends, pinOf, seller, you, type Via } from "./art/crowd";
import { icon } from "./art/draw";
import { avatar, cast, type Face, figure } from "./art/people";
import { lamp, stallPicture, stallPins } from "./art/stall";
import { arrowIn, arrowOut, bike, logoMark, server } from "./art/things";
import type { Person } from "./client/crowd";
import { route } from "./route";
import { app, site, source } from "./site";
import { type Language, languages, type Texts } from "./texts";

export type Assets = {
  readonly style: string;
  readonly script: string;
  readonly fonts: readonly string[];
  readonly share: string;
};

type Side = keyof Texts["sides"];
type Kind = "bitcoin" | "item" | "service";

const each = <T>(items: readonly T[], show: (item: T, index: number) => string) => items.map(show).join("");
const money = (text: string) => text.replaceAll(" ", "\u00A0");

/** The hook of ď in Unbounded reaches over the next space. */
const heading = (text: string) => `<h2>${text.replaceAll("ď ", '<span class="hook">ď</span> ')}</h2>`;

const languageLinks = (current: Language) =>
  each(languages, ({ code, name, path }) => {
    const short = code.toUpperCase();
    return `<a href="${path}" lang="${code}" hreflang="${code}" title="${name}" aria-label="${short}, ${name}"${code === current.code ? ' aria-current="page"' : ""}>${short}</a>`;
  });

const logo = (language: Language) => `<a class="logo" href="${language.path}">${logoMark("currentColor")}Vextr</a>`;

/** The app reads the language and takes it out of the address. No server gets what stands after #. */
const openApp = ({ code }: Language, text: string, look: string) => `<a class="button ${look}" href="${app}/#lang=${code}">${text}</a>`;

// ---------- offers, as the app shows them ----------

type Offer = {
  readonly who: Look;
  readonly connection: string;
  readonly side: Side;
  readonly kind: Kind;
  readonly details?: {
    readonly price: string;
    readonly rate?: string;
    readonly title?: string;
    readonly text: string;
    readonly place: string;
    readonly payment: string;
    readonly age: string;
    readonly photo?: string;
  };
};

const tag = (t: Texts, side: Side, kind: Kind) => {
  const label = `<span>${t.sides[side]}${icon(kind)}</span>`;
  return side === "sells" || side === "offers"
    ? `<span class="tag gives">${label}${arrowOut}</span>`
    : `<span class="tag wants">${arrowIn}${label}</span>`;
};

const card = (t: Texts, { who, connection, side, kind, details }: Offer, look = "") =>
  `<article class="card ${look}"><div class="who">${avatar(who)}<b>${connection}</b>${tag(t, side, kind)}</div>${
    details
      ? `<div class="offer"><div><p class="price">${details.price}</p>${details.rate ? `<p class="rate">${details.rate}</p>` : ""}${details.title ? `<p class="strong">${details.title}</p>` : ""}<p>${details.text}</p></div>${details.photo ?? ""}</div><p class="foot"><b>${details.place} · ${details.payment}</b><span class="quiet">${details.age}</span></p>`
      : ""
  }</article>`;

const offersOf = (t: Texts) => {
  const bikeOffer: Offer = {
    who: cast.cyclist,
    connection: t.connections.tomas,
    side: "sells",
    kind: "item",
    details: {
      price: money("14 500 Kč"),
      title: t.offers.bike,
      text: t.offers.bikeText,
      place: "Olomouc",
      payment: t.offers.cashAndLightning,
      age: t.offers.thisWeek,
      photo: bike,
    },
  };
  const buyer: Offer = {
    who: cast.mop,
    connection: t.connections.number,
    side: "buys",
    kind: "bitcoin",
    details: {
      price: money("3 000 Kč"),
      rate: t.offers.marketRate,
      text: t.offers.saving,
      place: "Praha",
      payment: t.offers.cash,
      age: t.offers.today,
    },
  };
  const tap: Offer = {
    who: cast.muffs,
    connection: t.connections.club,
    side: "needs",
    kind: "service",
    details: {
      price: money("30 €"),
      title: t.offers.tap,
      text: t.offers.tapText,
      place: "Trenčín",
      payment: t.offers.cash,
      age: t.offers.thisWeek,
    },
  };
  const evening: Offer = {
    who: cast.friend,
    connection: t.connections.eva,
    side: "sells",
    kind: "bitcoin",
    details: {
      price: `${money("10 000 –")} ${money("250 000 Kč")}`,
      rate: t.offers.overMarket,
      text: t.offers.evening,
      place: "Brno",
      payment: t.offers.cash,
      age: t.offers.today,
    },
  };
  return { bikeOffer, buyer, tap, evening };
};

// ---------- people on the thread ----------

type Knot = {
  readonly order: number;
  /** The side the thread comes from when the person before stands in another picture. */
  readonly from?: "left" | "right";
  /** How deep the thread hangs before this knot. */
  readonly sag?: number;
};

const knot = ({ order, from, sag }: Knot, left: string, top: string) =>
  `<i class="pin" data-order="${order}"${from ? ` data-from="${from}"` : ""}${sag ? ` data-sag="${sag}"` : ""} style="left:${left};top:${top}"></i>`;

type Standing = Knot & {
  readonly name?: string;
  readonly look?: string;
  readonly face?: Face;
  /** Where the figure is cut and where the thread is pinned, on the 48 grid. */
  readonly height?: number;
  readonly pin?: number;
};

const standing = (who: Look, { name, look = "", face, height = 56, pin = 43.2, ...place }: Standing) =>
  `<div class="someone ${look}">${figure(who, height, face)}${knot(place, "50%", `${((pin / height) * 100).toFixed(1)}%`)}${name ? `<span class="name">${name}</span>` : ""}</div>`;

// ---------- sections ----------

const header = (language: Language, t: Texts) => `<a class="skip" href="#main">${t.nav.skip}</a>
<header>${logo(language)}<nav class="links" aria-label="${t.nav.main}"><a href="#how">${t.nav.how}</a><a href="#privacy">${t.nav.privacy}</a><a href="#open">${t.nav.open}</a><a href="#questions">${t.nav.questions}</a></nav><nav class="languages" aria-label="${t.nav.language}">${languageLinks(language)}</nav>${openApp(language, t.nav.openApp, "tiled")}</header>`;

const viaNames: Readonly<Record<Via, string>> = { eva: "Eva", tomas: "Tomáš", jana: "Jana" };

const peopleData = (t: Texts): readonly (Person | null)[] =>
  crowd.map((one) => {
    if (!one.known) return null;
    const via = "via" in one.known ? one.known.via : undefined;
    return {
      pin: pinOf(one),
      top: one.top,
      text: t.connections["via" in one.known ? one.known.via : one.known.friend],
      ...(via && { via: { name: viaNames[via], pin: pinOf(friends[via]), top: friends[via].top } }),
    };
  });

const crowdField = (t: Texts) => {
  const first = route([pinOf(you), pinOf(friends.eva), pinOf(seller)]);
  const label = (one: typeof you, look: string, text: string) =>
    `<span class="tip name ${look}" style="left:${one.x}px;top:${one.top - 11}px">${text}</span>`;
  const offers = each(crowd, (one, index) =>
    one.known && "offer" in one.known && one.known.offer
      ? `<span class="tip offered" data-person="${index}"${one === seller ? " hidden" : ""} style="left:${one.x}px;top:${one.top - 4}px">${tag(t, one.known.offer.side, one.known.offer.kind)}</span>`
      : "",
  );
  return `<div class="crowd"><div class="field" data-first="${crowd.indexOf(seller)}" role="img" aria-label="${t.hero.crowd}"><svg viewBox="0 0 2000 580">${crowdPicture}<path class="route draw" pathLength="1" d="${first.line}"/><g class="knots">${first.knots}</g></svg>${offers}${label(you, "you", t.people.you)}${label(friends.eva, "via", t.people.eva)}<div class="tip full" style="left:${seller.x}px;top:${seller.top - 8}px">${t.connections.eva}${tag(t, "sells", "bitcoin")}</div></div><script type="application/json" id="people">${JSON.stringify(peopleData(t))}</script></div>`;
};

const hero = (language: Language, t: Texts) => `<div class="hero"><div class="pitch"><h1>${t.hero.title}</h1><div><p class="lead wide">${t.hero.lead}</p><p class="lead narrow">${t.hero.leadShort}</p><div class="actions">${openApp(language, t.hero.openApp, "main")}<a class="button tiled" href="#how">${t.hero.how}</a></div><p class="note">${t.hero.note}</p></div></div>${crowdField(t)}</div>`;

const market = (t: Texts) => {
  const { bikeOffer, buyer, tap } = offersOf(t);
  return `<section class="market"><div class="title"><h2>${t.market.title}</h2><p class="quiet">${t.market.examples}</p></div><div class="stands" tabindex="0" role="group" aria-label="${t.market.examples}">${each([bikeOffer, buyer, tap], (offer) => `<div class="stand">${figure(offer.who, 52)}${card(t, offer)}</div>`)}</div></section>`;
};

const step = ({ label, title }: { readonly label: string; readonly title: string }, text: string) =>
  `<div class="words"><p class="step">${label}</p><h3>${title}</h3>${text}</div>`;

const steps = (t: Texts) => {
  const { bikeOffer, evening } = offersOf(t);
  const ways: ReadonlyArray<readonly [IconName, string]> = [
    ["qr", t.how.people.code],
    ["people", t.how.people.clubs],
    ["nodes", t.how.people.nostr],
    ["phone", t.how.people.phone],
  ];
  const deal = [
    [t.deal.amount, money("10 000 Kč")],
    [t.deal.time, t.deal.monday],
    [t.deal.place, "Brno"],
    [t.deal.payment, t.offers.cash],
  ] as const;
  const { people, offers, chat } = t.how;
  return `<section class="steps" id="how"><h2>${t.how.title}</h2>
<div class="panel moves">${step(people, `<p>${people.start}</p><ul class="ways">${each(ways, ([sign, way]) => `<li>${icon(sign)}${way}</li>`)}</ul>`)}<div class="scene wall paper0"><div class="line">${standing(cast.you, { order: 0, name: t.people.you })}${standing(cast.eva, { order: 1, name: t.people.eva, look: "arrives" })}</div></div></div>
<div class="panel flip">${step(offers, `<p>${offers.text}</p>`)}<div class="scene app wall paper6"><div class="line">${standing(cast.eva, { order: 2, name: t.people.eva, from: "left", height: 104 })}${standing(cast.friend, { order: 3, height: 104 })}</div><div class="device"><p class="tabs"><b>${t.app.market}</b>${t.app.myOffers}${icon("search")}</p><p class="chips">${icon("filter")}<span>${t.app.buyBitcoin}</span><span>${t.app.sellBitcoin}</span><span>${t.app.buyThings}</span></p>${card(t, evening)}${card(t, bikeOffer)}</div></div></div>
<div class="panel night">${step(chat, `<p>${chat.text}</p>`)}<div class="scene"><div class="lamp">${lamp}</div><div class="line">${standing(cast.you, { order: 5, face: "you", height: 75, pin: 42 })}${standing(cast.friend, { order: 4, face: "friend", from: "right", height: 75, pin: 42 })}</div><div class="card front deal"><p class="agreed">${t.deal.agreed}${icon("check")}</p><dl>${each(deal, ([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`)}</dl></div></div></div>
</section>`;
};

const shared = (t: Texts) => `<section class="shared"><div class="panel moves"><div class="told">${heading(t.shared.title)}<p>${t.shared.text}</p><p class="note">${t.shared.note}</p></div>
<div class="trio" role="img" aria-label="${t.shared.picture}">${standing(cast.you, { order: 6, name: t.people.you, from: "left", pin: 36.5 })}${standing(cast.eva, { order: 7, name: t.people.evaNotHere, look: "leaving", pin: 36.5, sag: 14 })}${standing(cast.someone, { order: 8, height: 49, pin: 37, sag: 8 })}</div>${card(t, { who: cast.someone, connection: t.connections.evasNumber, side: "sells", kind: "item" }, "reached")}</div></section>`;

const fact = (title: string, sign: IconName, text: string, look = "") =>
  `<div class="fact ${look}"><h3>${icon(sign)}${title}</h3>${text}</div>`;

const more = (title: string, text: string) =>
  `<details class="more"><summary>${title}${icon("next")}</summary>${text}</details>`;

const privacy = (t: Texts) => {
  const { phone, others, servers, details, limits } = t.privacy;
  const kinds = [
    [t.servers.verifier, servers.verifier],
    [t.servers.directories, servers.directories],
    [t.servers.relays, servers.relays],
  ] as const;
  const paragraphs = [details.verifier, details.directories, details.circles, details.relays, details.photos, details.sync, details.rest];
  return `<section id="privacy"><div class="plain"><div class="aside"><div><h2>${t.privacy.title}</h2><p class="subtitle">${t.privacy.subtitle}</p></div><div class="watch panel wall paper3">${standing(cast.someone, { order: 9, from: "left" })}</div></div>
<div class="facts">${fact(phone.title, "phone", `<p>${phone.without} ${phone.confirm}</p>`)}${fact(others.title, "hidden", `<p>${others.hidden}</p><p>${others.givesAway}</p>`)}</div>
${fact(servers.title, "server", `<p class="big">${servers.text}</p><div class="kinds">${each(kinds, ([name, text]) => `<div><b>${name}</b><p>${text}</p></div>`)}</div>${more(details.title, `<div class="columns">${each(paragraphs, (text) => `<p>${text}</p>`)}</div>`)}`, "servers")}
${fact(limits.title, "alert", `<p class="big">${limits.operator}</p><div><p>${limits.unaffected}</p><p>${limits.promise}</p><p>${limits.early}</p></div>`, "limits")}</div></section>`;
};

const open = (t: Texts) => {
  const shelf = [
    [server("#5AAAA7", "#378486", "check"), t.servers.verifier],
    [server("#D27A60", "#A34630", "doc"), t.servers.directory],
    [server("#A67DBB", "#875F9C", "doc"), t.servers.directory],
    [server("#6C9BCB", "#4A78AB", "picture"), t.servers.photos],
  ] as const;
  return `<section id="open"><div class="panel"><div class="words"><h2>${t.open.title}</h2><p>${t.open.text}</p>${more(t.open.nostrTitle, `<p>${t.open.nostr}</p><p>${t.open.sameServers}</p>`)}<div class="buttons"><a class="button raised" href="${source.code}">${t.open.code}</a><a class="button raised" href="${source.protocol}">${t.open.protocol}</a><a class="button raised" href="${source.ownServer}">${t.open.ownServer}</a></div></div>
<div class="scene shop wall paper2">${standing(cast.cap, { order: 10, from: "right" })}<div class="shelf">${each(shelf, ([picture, name]) => `<div>${picture}${name}</div>`)}</div></div></div></section>`;
};

const questions = (t: Texts) => {
  const { fees, money: custody, phone, lostPhone, apps, safety } = t.questions;
  const list = [
    [cast.beanie, fees],
    [cast.bucket, custody],
    [cast.crop, phone],
    [cast.muffs, lostPhone],
    [cast.phones, apps],
    [cast.beret, safety],
  ] as const;
  return `<section id="questions"><div class="ask"><h2>${t.questions.title}</h2><div class="list">${each(list, ([who, { question, answer }], index) => `<details${index === 0 ? " open" : ""}><summary>${avatar(who)}<span>${question}</span>${icon("next")}</summary><p>${answer}</p></details>`)}</div></div></section>`;
};

const closing = (language: Language, t: Texts) => `<section><div class="stall" role="img" aria-label="${t.closing.stall}"><div>${stallPicture}${each(stallPins, ({ left, top }, index) => knot({ order: 20 + index }, left, top))}</div></div><div class="end">${heading(t.closing.title)}<p class="quiet">${t.closing.text}</p>${openApp(language, t.closing.openApp, "main")}</div></section>`;

const footer = (language: Language, t: Texts) => `<footer>${logo(language)}<div class="languages">${languageLinks(language)}</div><p class="quiet">${t.footer.tagline}</p><nav class="project" aria-label="${t.nav.project}"><a href="${source.code}">${t.footer.code}</a><a href="${source.protocol}">${t.footer.protocol}</a><a href="${source.ownServer}">${t.footer.ownServer}</a></nav></footer>`;

// ---------- documents ----------

const icons = `<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.png" sizes="48x48" type="image/png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">`;

const head = ({ style, fonts }: Pick<Assets, "style" | "fonts">) => `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="dark light"><meta name="theme-color" content="#0A0A0A" media="(prefers-color-scheme: dark)"><meta name="theme-color" content="#FFFFFF" media="(prefers-color-scheme: light)">
${each(fonts, (font) => `<link rel="preload" href="${font}" as="font" type="font/woff2" crossorigin>`)}<link rel="stylesheet" href="${style}">${icons}`;

export const page = (language: Language, t: Texts, assets: Assets) => {
  const address = site + language.path;
  return `<!doctype html>
<html lang="${language.code}"><head>${head(assets)}
<title>${t.meta.title}</title><meta name="description" content="${t.meta.description}">
<link rel="canonical" href="${address}">${each(languages, ({ code, path }) => `<link rel="alternate" hreflang="${code}" href="${site}${path}">`)}<link rel="alternate" hreflang="x-default" href="${site}/">
<meta property="og:type" content="website"><meta property="og:site_name" content="Vextr"><meta property="og:url" content="${address}"><meta property="og:locale" content="${language.locale}">${each(languages, ({ code, locale }) => (code === language.code ? "" : `<meta property="og:locale:alternate" content="${locale}">`))}<meta property="og:title" content="${t.meta.shareTitle}"><meta property="og:description" content="${t.meta.shareDescription}"><meta property="og:image" content="${site}${assets.share}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${t.meta.shareAlt}"><meta name="twitter:card" content="summary_large_image">
<script type="module" src="${assets.script}" blocking="render"></script></head>
<body>${header(language, t)}
<main id="main"><svg class="thread" aria-hidden="true"><path/></svg>
${hero(language, t)}
${market(t)}
${steps(t)}
${shared(t)}
${privacy(t)}
${open(t)}
${questions(t)}
${closing(language, t)}
</main>
${footer(language, t)}</body></html>
`;
};

/** There is one page for lost visitors, so it speaks every language. */
export const lostPage = (all: ReadonlyArray<{ readonly language: Language; readonly t: Texts }>, assets: Pick<Assets, "style" | "fonts">) => `<!doctype html>
<html lang="en"><head>${head(assets)}<meta name="robots" content="noindex"><title>${all[0]?.t.lost.title} · Vextr</title></head>
<body class="lost"><header><a class="logo" href="/">${logoMark("currentColor")}Vextr</a></header>
<main><div class="nobody"><svg class="loose" viewBox="0 0 120 200" aria-hidden="true"><path d="M60 0V150"/><circle cx="60" cy="150" r="9"/></svg><div class="ghost">${figure(cast.you, 48)}</div></div>
<div class="ways-home">${each(all, ({ language, t }, index) => `<div lang="${language.code}">${index === 0 ? `<h1>${t.lost.title}</h1>` : `<p class="big">${t.lost.title}</p>`}<a href="${language.path}">${t.lost.home}</a></div>`)}</div></main></body></html>
`;
