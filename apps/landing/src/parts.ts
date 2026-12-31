import type { Look } from "../../app/src/ui/people/look";
import { icon } from "./art/draw";
import { avatar } from "./art/people";
import { arrowIn, arrowOut, logoMark } from "./art/things";
import { app, site, source } from "./site";
import { type Language, languages, type Texts } from "./texts";

export type Assets = {
  readonly style: string;
  readonly script: string;
  readonly fonts: readonly string[];
  readonly share: string;
};

export type Side = keyof Texts["sides"];
type Kind = "bitcoin" | "item" | "service";

/** The pages that exist in every language. */
export const places = ["front", "network", "friends", "rules", "privacy"] as const;
type Place = (typeof places)[number];

export const each = <T>(items: readonly T[], show: (item: T, index: number) => string) => items.map(show).join("");
export const money = (text: string) => text.replaceAll(" ", "\u00A0");

/** The hooks of ď and ľ in Unbounded reach over the next space. */
const withHooks = (text: string) => text.replace(/[ďľ](?= )/g, '<i class="hook">$&</i>');
export const heading = (text: string) => `<h2>${withHooks(text)}</h2>`;

/** The headline breaks after its first sentence or comma. */
export const headline = (text: string) => withHooks(text.replace(/[^.,]+[.,]\s*/g, "<span>$&</span>"));

export const addressOf = (language: Language, place: Place) => language.path + (place === "front" ? "" : language[place]);

const languageLinks = (current: Language, place: Place) =>
  each(languages, (language) => {
    const { code, name } = language;
    const short = code.toUpperCase();
    return `<a href="${addressOf(language, place)}" lang="${code}" hreflang="${code}" title="${name}" aria-label="${short}, ${name}"${code === current.code ? ' aria-current="page"' : ""}>${short}</a>`;
  });

const logo = (language: Language) => `<a class="logo" href="${language.path}">${logoMark("currentColor")}Vextr</a>`;

/** The app reads the language and takes it out of the address. No server gets what stands after #. */
export const openApp = ({ code }: Language, text: string, look: string) => `<a class="button ${look}" href="${app}/#lang=${code}">${text}</a>`;

// ---------- offers, as the app shows them ----------

export type Offer = {
  readonly who: Look;
  readonly connection: string;
  /** "+3 more" */
  readonly more?: string;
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

export const tag = (t: Texts, side: Side, kind: Kind, amount = "") => {
  const label = `<span>${t.sides[side]}${icon(kind)}${amount}</span>`;
  return side === "sells" || side === "offers"
    ? `<span class="tag gives">${label}${arrowOut}</span>`
    : `<span class="tag wants">${arrowIn}${label}</span>`;
};

export const card = (t: Texts, { who, connection, more, side, kind, details }: Offer, look = "") =>
  `<article class="card ${look}"><div class="who">${avatar(who)}<div${more ? ' class="counted"' : ""}><b>${connection}</b>${more ? `<span class="quiet">${more}</span>` : ""}${tag(t, side, kind)}</div></div>${
    details
      ? `<div class="offer"><div><p class="price">${details.price}</p>${details.rate ? `<p class="rate">${details.rate}</p>` : ""}${details.title ? `<p class="strong">${details.title}</p>` : ""}<p>${details.text}</p></div>${details.photo ?? ""}</div><p class="foot"><b>${details.place} · ${details.payment}</b><span class="quiet">${details.age}</span></p>`
      : ""
  }</article>`;

// ---------- pictures ----------

type Label = { readonly text: string; readonly x: number; readonly y: number };

type Picture = {
  readonly art: string;
  readonly width: number;
  readonly height: number;
  /** The paper on the wall. */
  readonly paper: number;
  readonly about: string;
  readonly labels?: readonly Label[];
  readonly look?: string;
  readonly behind?: string;
};

const percent = (part: number, whole: number) => `${((part / whole) * 100).toFixed(1)}%`;

export const picture = ({ art, width, height, paper, about, labels = [], look = "", behind = "" }: Picture) =>
  `<div class="picture wall paper${paper} ${look}" role="img" aria-label="${about}">${behind}<div class="view"><svg viewBox="0 0 ${width} ${height}">${art}</svg>${each(labels, ({ text, x, y }) => `<span class="name" style="left:${percent(x, width)};top:${percent(y, height)}">${text}</span>`)}</div></div>`;

export const frame = (view: string, title: string, text: string) =>
  `<div class="frame">${view}<div class="caption"><h3>${title}</h3>${text}</div></div>`;

export const title = (text: string, below = "") =>
  `<div class="title">${heading(text)}${below && `<p class="quiet">${below}</p>`}</div>`;

// ---------- header and footer ----------

const header = (language: Language, t: Texts, place: Place) => {
  const { path } = language;
  return `<a class="skip" href="#main">${t.nav.skip}</a>
<header>${logo(language)}<nav class="links" aria-label="${t.nav.main}"><a href="${path}#how">${t.nav.how}</a><a href="${addressOf(language, "network")}"${place === "network" ? ' aria-current="page"' : ""}>${t.nav.network}</a><a href="${path}#privacy">${t.nav.privacy}</a><a href="${path}#open">${t.nav.open}</a><a href="${path}#questions">${t.nav.questions}</a></nav><nav class="languages" aria-label="${t.nav.language}">${languageLinks(language, place)}</nav>${openApp(language, t.nav.openApp, "tiled")}</header>`;
};

const footer = (language: Language, t: Texts, place: Place) => `<footer>${logo(language)}<div class="languages">${languageLinks(language, place)}</div><p class="quiet">${t.footer.tagline}</p><nav class="project" aria-label="${t.nav.project}"><a href="${addressOf(language, "network")}">${t.footer.network}</a><a href="${addressOf(language, "friends")}">${t.footer.friends}</a><a href="${addressOf(language, "rules")}">${t.footer.rules}</a><a href="${addressOf(language, "privacy")}">${t.footer.privacy}</a><a href="${source.code}">${t.footer.code}</a><a href="${source.protocol}">${t.footer.protocol}</a><a href="${source.ownServer}">${t.footer.ownServer}</a></nav></footer>`;

// ---------- documents ----------

const icons = `<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.png" sizes="48x48" type="image/png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">`;

export const head = ({ style, fonts }: Pick<Assets, "style" | "fonts">) => `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="format-detection" content="telephone=no">
<meta name="color-scheme" content="dark light"><meta name="theme-color" content="#0A0A0A" media="(prefers-color-scheme: dark)"><meta name="theme-color" content="#FFFFFF" media="(prefers-color-scheme: light)">
${each(fonts, (font) => `<link rel="preload" href="${font}" as="font" type="font/woff2" crossorigin>`)}<link rel="stylesheet" href="${style}">${icons}`;

type Content = {
  readonly place: Place;
  readonly title: string;
  readonly description: string;
  readonly shareTitle: string;
  readonly shareDescription: string;
  readonly main: string;
};

export const document = (language: Language, t: Texts, assets: Assets, { place, main, ...meta }: Content) => {
  const address = site + addressOf(language, place);
  return `<!doctype html>
<html lang="${language.code}"><head>${head(assets)}
<title>${meta.title}</title><meta name="description" content="${meta.description}">
<link rel="canonical" href="${address}">${each(languages, (other) => `<link rel="alternate" hreflang="${other.code}" href="${site}${addressOf(other, place)}">`)}<link rel="alternate" hreflang="x-default" href="${site}${addressOf(languages[0], place)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Vextr"><meta property="og:url" content="${address}"><meta property="og:locale" content="${language.locale}">${each(languages, ({ code, locale }) => (code === language.code ? "" : `<meta property="og:locale:alternate" content="${locale}">`))}<meta property="og:title" content="${meta.shareTitle}"><meta property="og:description" content="${meta.shareDescription}"><meta property="og:image" content="${site}${assets.share}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${t.meta.shareAlt}"><meta name="twitter:card" content="summary_large_image">
<script type="module" src="${assets.script}" blocking="render"></script></head>
<body>${header(language, t, place)}
<main id="main">${main}</main>
${footer(language, t, place)}</body></html>
`;
};
