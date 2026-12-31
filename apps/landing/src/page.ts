import type { Look } from "../../app/src/ui/people/look";
import type { IconName } from "../../app/src/ui/icons";
import { crowd, crowdPicture, friends, pinOf, type PlacedOffer, seller, sellerOffer, you, type Via } from "./art/crowd";
import { icon } from "./art/draw";
import { avatar, cast, type Face, figure } from "./art/people";
import { lamp, stallPicture, stallPins } from "./art/stall";
import { bike, logoMark, server } from "./art/things";
import type { Person } from "./client/crowd";
import { route } from "./route";
import { addressOf, type Assets, card, document, each, head, heading, headline, money, type Offer, openApp, tag } from "./parts";
import { email, source } from "./site";
import type { Language, Texts } from "./texts";

// ---------- example offers ----------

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
    connection: t.connections.janaAndMarek,
    more: t.connections.twoSharedNumbers,
    side: "buys",
    kind: "bitcoin",
    details: {
      price: money("100 €"),
      rate: t.offers.marketRate,
      text: t.offers.saving,
      place: "Bratislava",
      payment: t.offers.cash,
      age: t.offers.today,
    },
  };
  const tap: Offer = {
    who: cast.muffs,
    connection: t.connections.numbersOfEvaAndJana,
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
    connection: t.connections.tomasAndMarek,
    more: t.connections.threeMore,
    side: "sells",
    kind: "bitcoin",
    details: {
      price: `${money(t.amounts.from)} ${money(t.amounts.to)}`,
      rate: t.offers.overMarket,
      text: t.offers.evening,
      place: t.amounts.town,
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

const amountOf = (t: Texts, { amount }: PlacedOffer) => (amount ? `${icon("cash")}<b>${money(t.amounts[amount])}</b>` : "");

const crowdField = (t: Texts) => {
  const first = route([pinOf(you), pinOf(friends.eva), pinOf(seller)]);
  const label = (one: typeof you, look: string, text: string) =>
    `<span class="tip name ${look}" style="left:${one.x}px;top:${one.top - 11}px">${text}</span>`;
  const offers = each(crowd, (one, index) =>
    one.known && "offer" in one.known && one.known.offer
      ? `<span class="tip offered" data-person="${index}"${one === seller ? " hidden" : ""} style="left:${one.x}px;top:${one.top}px">${tag(t, one.known.offer.side, one.known.offer.kind, amountOf(t, one.known.offer))}</span>`
      : "",
  );
  return `<div class="crowd"><div class="field" data-first="${crowd.indexOf(seller)}" role="img" aria-label="${t.hero.crowd}"><svg viewBox="0 0 2000 580">${crowdPicture}<path class="route draw" pathLength="1" d="${first.line}"/><g class="knots">${first.knots}</g></svg>${offers}${label(you, "you", t.people.you)}${label(friends.eva, "via", t.people.eva)}<div class="tip full" style="left:${seller.x}px;top:${seller.top - 8}px">${t.connections.eva}${tag(t, "sells", "bitcoin", amountOf(t, sellerOffer))}</div></div><script type="application/json" id="people">${JSON.stringify(peopleData(t))}</script></div>`;
};

const hero = (language: Language, t: Texts) => `<div class="hero"><div class="pitch"><div><h1>${headline(t.hero.title)}</h1></div><div><p class="lead">${t.hero.lead} <span>${t.hero.direct}</span></p><div class="actions">${openApp(language, t.hero.openApp, "main")}<a class="button tiled" href="#how">${t.hero.how}</a></div><p class="note"><a href="${addressOf(language, "network")}">${t.hero.standards}</a> <span>${t.hero.note}</span></p></div></div>${crowdField(t)}</div>`;

const market = (t: Texts) => {
  const { evening, buyer, bikeOffer, tap } = offersOf(t);
  const stand = (offer: Offer) => `<div class="stand">${figure(offer.who, 52)}${card(t, offer)}</div>`;
  return `<section class="market"><div class="title"><h2>${t.market.title}</h2><p class="quiet">${t.market.text}</p><p class="quiet example">${t.market.examples}</p></div><div class="stands">${stand(evening)}${stand(buyer)}<div class="more" tabindex="0" role="group" aria-label="${t.market.examples}">${stand(bikeOffer)}${stand(tap)}</div></div></section>`;
};

const step = ({ label, title }: { readonly label: string; readonly title: string }, text: string) =>
  `<div class="words"><p class="step">${label}</p><h3>${title}</h3>${text}</div>`;

const steps = (t: Texts) => {
  const { bikeOffer, evening } = offersOf(t);
  const throughEva: Offer = { ...evening, connection: t.connections.eva, more: undefined };
  const ways: ReadonlyArray<readonly [IconName, string]> = [
    ["qr", t.how.people.code],
    ["nodes", t.how.people.nostr],
    ["phone", t.how.people.phone],
  ];
  const deal = [
    [t.deal.amount, money(t.amounts.sale)],
    [t.deal.time, t.deal.monday],
    [t.deal.place, t.amounts.town],
    [t.deal.payment, t.offers.cash],
  ] as const;
  const { people, offers, chat } = t.how;
  return `<section class="steps" id="how"><h2>${t.how.title}</h2>
<div class="panel moves">${step(people, `<p>${people.start}</p><ul class="ways">${each(ways, ([sign, way]) => `<li>${icon(sign)}${way}</li>`)}</ul>`)}<div class="scene wall paper0"><div class="line">${standing(cast.you, { order: 0, name: t.people.you })}${standing(cast.eva, { order: 1, name: t.people.eva, look: "arrives" })}</div></div></div>
<div class="panel flip">${step(offers, `<p>${offers.text}</p>`)}<div class="scene app wall paper6"><div class="line">${standing(cast.eva, { order: 2, name: t.people.eva, from: "left", height: 104 })}${standing(cast.friend, { order: 3, height: 104 })}</div><div class="device"><p class="tabs"><b>${t.app.market}</b>${t.app.myOffers}${icon("search")}</p><p class="chips">${icon("filter")}<span>${t.app.buyBitcoin}</span><span>${t.app.sellBitcoin}</span><span>${t.app.buyThings}</span></p>${card(t, throughEva)}${card(t, bikeOffer)}</div></div></div>
<div class="panel night">${step(chat, `<p>${chat.text}</p>`)}<div class="scene"><div class="lamp">${lamp}</div><div class="line">${standing(cast.you, { order: 5, face: "you", height: 75, pin: 42 })}${standing(cast.friend, { order: 4, face: "friend", from: "right", height: 75, pin: 42 })}</div><div class="card front deal"><p class="agreed">${t.deal.agreed}${icon("check")}</p><dl>${each(deal, ([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`)}</dl></div></div></div>
</section>`;
};

const further = (language: Language, place: "network" | "friends", text: string) =>
  `<a class="further" href="${addressOf(language, place)}">${text}</a>`;

const shared = (language: Language, t: Texts) => `<section class="shared"><div class="panel moves"><div class="told">${heading(t.shared.title)}<p>${t.shared.text}</p><p class="note">${t.shared.note}</p>${further(language, "friends", t.shared.more)}</div>
<div class="trio" role="img" aria-label="${t.shared.picture}">${standing(cast.you, { order: 6, name: t.people.you, from: "left", pin: 36.5 })}${standing(cast.eva, { order: 7, name: t.people.evaNotHere, look: "leaving", pin: 36.5, sag: 14 })}${standing(cast.someone, { order: 8, height: 49, pin: 37, sag: 8 })}</div>${card(t, { who: cast.someone, connection: t.connections.evasNumber, side: "sells", kind: "item" }, "reached")}</div></section>`;

const fact = (title: string, sign: IconName, text: string, look = "") =>
  `<div class="fact ${look}"><h3>${icon(sign)}${title}</h3>${text}</div>`;

const privacy = (language: Language, t: Texts) => {
  const { phone, others, servers, alpha, contact } = t.privacy;
  const kinds = [
    [t.servers.verifier, servers.verifier],
    [t.servers.directories, servers.directories],
    [t.servers.relays, servers.relays],
  ] as const;
  return `<section id="privacy"><div class="plain"><div class="aside"><div><h2>${t.privacy.title}</h2><p class="subtitle">${t.privacy.subtitle}</p></div><div class="watch panel wall paper3">${standing(cast.someone, { order: 9, from: "left" })}</div></div>
<div class="facts">${fact(phone.title, "phone", `<p>${phone.without} ${phone.confirm}</p>`)}${fact(others.title, "hidden", `<p>${others.hidden}</p><p>${others.givesAway}</p><p>${others.numberCheck}</p>`)}</div>
${fact(servers.title, "server", `<p class="big">${servers.text}</p><div class="kinds">${each(kinds, ([name, text]) => `<div><b>${name}</b><p>${text}</p></div>`)}</div>${further(language, "network", servers.more)}`, "servers")}
<p class="alpha">${alpha} ${contact} <a href="mailto:${email}">${email}</a></p></div></section>`;
};

const open = (language: Language, t: Texts) => {
  const shelf = [
    [server("#5AAAA7", "#378486", "check"), t.servers.verifier],
    [server("#D27A60", "#A34630", "doc"), t.servers.directory],
    [server("#A67DBB", "#875F9C", "doc"), t.servers.directory],
    [server("#6C9BCB", "#4A78AB", "picture"), t.servers.photos],
  ] as const;
  return `<section id="open"><div class="panel"><div class="words"><h2>${t.open.title}</h2><p>${t.open.text}</p>${further(language, "network", t.open.more)}<div class="buttons"><a class="button raised" href="${source.code}">${t.open.code}</a><a class="button raised" href="${source.protocol}">${t.open.protocol}</a><a class="button raised" href="${source.ownServer}">${t.open.ownServer}</a></div></div>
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

// ---------- documents ----------

export const frontPage = (language: Language, t: Texts, assets: Assets) =>
  document(language, t, assets, {
    ...t.meta,
    place: "front",
    main: `<svg class="thread" aria-hidden="true"><path/></svg>
${hero(language, t)}
${market(t)}
${steps(t)}
${shared(language, t)}
${privacy(language, t)}
${open(language, t)}
${questions(t)}
${closing(language, t)}
`,
  });

/** There is one page for lost visitors, so it speaks every language. */
export const lostPage = (all: ReadonlyArray<{ readonly language: Language; readonly t: Texts }>, assets: Pick<Assets, "style" | "fonts">) => `<!doctype html>
<html lang="en"><head>${head(assets)}<meta name="robots" content="noindex"><title>${all[0]?.t.lost.title} · Vextr</title></head>
<body class="lost"><header><a class="logo" href="/">${logoMark("currentColor")}Vextr</a></header>
<main><div class="nobody"><svg class="loose" viewBox="0 0 120 200" aria-hidden="true"><path d="M60 0V150"/><circle cx="60" cy="150" r="9"/></svg><div class="ghost">${figure(cast.you, 48)}</div></div>
<div class="ways-home">${each(all, ({ language, t }, index) => `<div lang="${language.code}">${index === 0 ? `<h1>${t.lost.title}</h1>` : `<p class="big">${t.lost.title}</p>`}<a href="${language.path}">${t.lost.home}</a></div>`)}</div></main></body></html>
`;
