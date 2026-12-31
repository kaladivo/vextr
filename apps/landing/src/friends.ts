import { icon } from "./art/draw";
import { avatar, cast } from "./art/people";
import * as story from "./art/story";
import { server } from "./art/things";
import { addressOf, type Assets, card, document, each, frame, heading, headline, openApp, picture, title } from "./parts";
import { file, source } from "./site";
import type { Language, Texts } from "./texts";

/** The wall changes with the day. */
const POSTING_DAY = 6;
const WEEK_LATER = 0;

type Scene = Omit<Parameters<typeof picture>[0], "width" | "height" | "look"> & { readonly height?: number };

const scene = (one: Scene) => picture({ width: story.WIDTH, height: story.HEIGHT, look: "arriving", ...one });

export const journeyPicture = (t: Texts) =>
  scene({
    art: story.journey,
    paper: WEEK_LATER,
    about: t.friends.picture,
    labels: [
      { text: t.people.you, x: 74, y: 28 },
      { text: t.people.evaNotHere, x: 200, y: 28 },
      { text: t.people.tom, x: 326, y: 28 },
      { text: t.network.relay, x: 130, y: 286 },
    ],
  });

// ---------- the exact version ----------

type Link = readonly [name: string, address: string];
type Formula = readonly [name: string, value: string];
type Exact = {
  readonly words: { readonly topic: string; readonly exact: string };
  readonly formulas?: readonly Formula[];
  readonly protocol: readonly Link[];
  readonly code: readonly Link[];
  readonly standards?: readonly Link[];
};

const section = (number: number, headingId: string): Link => [`PROTOCOL.md §${number}`, file("docs/PROTOCOL.md", headingId)];
const spec = {
  keys: section(1, "1-keys"),
  servers: section(2, "2-verifier-and-directories"),
  reach: section(3, "3-who-can-be-reached"),
  friends: section(4, "4-mutual-friends"),
  offers: section(5, "5-offers"),
  chat: section(6, "6-requests-and-chat"),
  relays: section(7, "7-relays"),
  formats: section(11, "11-wire-formats"),
  api: ["SERVICES.md", file("docs/SERVICES.md", "api-of-the-verifier-and-the-directory")],
} as const;

const sourceFile = (path: string): Link => [path.slice(path.lastIndexOf("/") + 1), file(path)];
const core = (name: string) => sourceFile(`packages/core/src/${name}.ts`);
const nip = (number: number): Link => [`NIP-${number}`, `https://github.com/nostr-protocol/nips/blob/master/${number}.md`];
const rfc = (number: number): Link => [`RFC ${number}`, `https://www.rfc-editor.org/rfc/rfc${number}`];

const paragraphs = (text: string) => each(text.replace(/`([^`]+)`/g, "<code>$1</code>").split("\n"), (one) => `<p>${one}</p>`);

const link = ([name, address]: Link) => `<a href="${address}">${name}</a>`;

const underTheHood = (t: Texts, { words, formulas = [], protocol, code, standards = [] }: Exact) => {
  const { refs, underTheHood: name } = t.friends;
  const sources = [[refs.protocol, protocol], [refs.code, code], [refs.standards, standards]] as const;
  return `<details class="exact"><summary>${icon("service")}<span><b>${name}</b><span class="quiet">${words.topic}</span></span>${icon("next")}</summary><div class="inside"><div>${paragraphs(words.exact)}</div><div>${
    formulas.length > 0 ? `<dl class="formulas">${each(formulas, ([left, right]) => `<div><dt>${left}</dt><dd>= ${right}</dd></div>`)}</dl>` : ""
  }<dl class="refs">${each(sources, ([kind, links]) => (links.length > 0 ? `<div><dt>${kind}</dt><dd>${each(links, link)}</dd></div>` : ""))}</dl></div></div></details>`;
};

// ---------- the story ----------

type Step = {
  readonly number: number;
  readonly words: { readonly title: string; readonly text: string };
  readonly view: string;
  readonly more?: string;
  readonly exact: Exact;
};

const step = (t: Texts, { number, words, view, more = "", exact }: Step) =>
  `<article class="stage"><div class="top"><p class="step">${t.friends.step} ${number}</p>${heading(words.title)}</div>${view}<p class="plainly">${words.text}</p>${more}${underTheHood(t, exact)}</article>`;

const when = (text: string, look = "") => `<p class="when ${look}">${text}</p>`;

const NUMBER = "+420 000 000 111";
/**
 * Calculated once with @noble/curves and two made-up directory keys: a random mask, the number under it, and K_Eva,
 * which came out the same every time.
 */
const LOOKUPS = [
  ["cbbd…6b02", "bcac…dd37"],
  ["4ef0…e20d", "9aa7…9c46"],
  ["ad91…db07", "96cd…ad14"],
  ["5998…9605", "14b0…8623"],
  ["5d36…c300", "e8c8…ba0f"],
  ["520e…2003", "54f3…b75f"],
] as const;
const CIRCLE_KEY = "ccee…c97b";

const demo = (t: Texts) => {
  const { demo: words } = t.friends;
  const [yours, ...toms] = LOOKUPS;
  const values = (lookups: readonly (readonly [mask: string, sent: string])[]) => {
    const row = (name: string, all: readonly string[], look = "") =>
      `<div class="${look}"><dt>${name}</dt><dd><code data-values="${all.join(" ")}">${all[0]}</code></dd></div>`;
    return `<dl>${row(words.mask, lookups.map(([mask]) => mask))}${row(words.sent, lookups.map(([, sent]) => sent), "sent")}<div class="result"><dt>${words.key}</dt><dd>${story.alone.contactKey}<code>${CIRCLE_KEY}</code></dd></div></dl>`;
  };
  return `<div class="demo"><div class="told"><h3>${words.title}</h3><p>${words.text}</p><button class="button raised" type="button" hidden>${icon("retry")}${words.button}</button></div>
<div class="lookups"><p>${words.number}<code>${NUMBER}</code></p><div><p class="strong">${avatar(cast.you)}${words.you}</p>${values([yours])}</div><div aria-live="polite"><p class="strong">${avatar(cast.tom)}${words.tom}</p>${values(toms)}</div></div>
<p class="quiet">${words.note}</p></div>`;
};

const steps = (t: Texts) => {
  const { friends: words, people } = t;
  const you = { text: people.you, x: 74, y: 28 };
  const relay = { text: t.network.relay, x: 130, y: 286 };
  const offer = card(t, { who: cast.beanie, connection: t.connections.evasNumber, side: "sells", kind: "bitcoin" });
  const list: readonly Omit<Step, "number">[] = [
    {
      words: words.post,
      view: scene({ art: story.post, paper: POSTING_DAY, about: words.post.picture, labels: [{ ...you, x: 84 }, relay] }),
      exact: {
        words: words.post,
        formulas: [
          ["O", 'sk("offer/" + offer id)'],
          ["B", 'sk("body/" + offer id + "/" + generation id)'],
          ["box", "wrap 1059 to B.pk (seal 13 by O.sk (offer 30402))"],
        ],
        protocol: [spec.keys, spec.offers],
        code: [core("offer"), core("body"), core("wrap"), core("keys"), sourceFile("apps/app/src/engine/posting.ts")],
        standards: [nip(99), nip(69), nip(59), nip(44)],
      },
    },
    {
      words: words.hide,
      view: scene({
        art: story.hide,
        paper: POSTING_DAY,
        about: words.hide.picture,
        labels: [{ ...you, x: 84 }, { text: people.evaNotHere, x: 318, y: 26 }, relay],
      }),
      exact: {
        words: words.hide,
        formulas: [
          ["note", "wrap 1059 to circle.pk (seal 13 by O.sk (pointer 1597))"],
          ["mac", "HMAC-SHA256(circle MAC key, O.pk || B.pk || circle.pk || type)"],
        ],
        protocol: [spec.reach, spec.offers, spec.formats],
        code: [core("pointer"), core("reach"), core("posting"), core("circle")],
        standards: [nip(59), nip(44)],
      },
    },
    {
      words: words.confirm,
      view: scene({
        art: story.confirm,
        paper: WEEK_LATER,
        about: words.confirm.picture,
        labels: [you, { text: people.tom, x: 200, y: 28 }, { text: t.servers.verifier, x: 319, y: 18 }, relay],
      }),
      exact: {
        words: words.confirm,
        formulas: [
          ["output", 'VOPRF(verifier_oprf_sk, "tel:+&lt;digits&gt;")'],
          ["hash", 'SHA256("featherbook/v2\\n" + domain + "\\n" || output)'],
        ],
        protocol: [spec.servers, spec.formats, spec.api],
        code: [
          sourceFile("services/verifier/src/verification.ts"),
          sourceFile("services/verifier/src/attester.ts"),
          sourceFile("packages/server-kit/src/store/lookupQuotas.ts"),
        ],
        standards: [nip(98)],
      },
    },
    {
      words: words.lookUp,
      view: scene({
        art: story.lookUp,
        height: story.TALL,
        paper: WEEK_LATER,
        about: words.lookUp.picture,
        labels: [
          { text: t.servers.directory, x: 64, y: 16 },
          { text: t.servers.directory, x: 336, y: 16 },
          { text: words.lookUp.maskedNumber, x: 200, y: 36 },
          { text: people.tom, x: 200, y: 144 },
          { text: people.you, x: 52, y: 236 },
          { text: people.eva, x: 348, y: 236 },
        ],
      }),
      more: demo(t),
      exact: {
        words: words.lookUp,
        formulas: [
          ["id", '"tel:+&lt;digits&gt;"'],
          ["blinded", "r · HashToGroup(id)"],
          ["answer_j", "k_j · blinded"],
          ["out_j", "Finalize(id, r, answer_j)"],
          ["K_Eva", 'HKDF-SHA256(ikm = out_1 || out_2, salt = "vextr/v1", info = "contact-circle", len = 32)'],
          ["circle", 'sk("key"), bytes("mac") from K_Eva'],
        ],
        protocol: [spec.servers, spec.api],
        code: [
          sourceFile("packages/service-client/src/lookUpContacts.ts"),
          sourceFile("packages/service-client/src/wire/voprfBatch.ts"),
          sourceFile("packages/server-kit/src/lookup/evaluation.ts"),
          core("circle"),
          sourceFile("apps/app/src/engine/config.ts"),
        ],
        standards: [rfc(9497), rfc(5869)],
      },
    },
    {
      words: words.open,
      view: `<div class="opened-offer">${scene({
        art: story.open,
        paper: WEEK_LATER,
        about: words.open.picture,
        labels: [you, { text: people.tom, x: 206, y: 28 }, relay],
      })}${offer}</div>`,
      exact: {
        words: words.open,
        formulas: [
          ["read", 'HMAC-SHA256(bytes("request") from B.sk, R.pk || O.pk)'],
          ["circle", "HMAC-SHA256(circle MAC key, O.pk || R.pk || circle.pk)"],
        ],
        protocol: [spec.offers, spec.chat, spec.relays],
        code: [core("net/wraps"), core("pointer"), core("body"), core("request")],
        standards: [nip(59)],
      },
    },
  ];
  const [first = "", second = "", ...later] = list.map((one, index) => step(t, { ...one, number: index + 1 }));
  return `<section class="story">${when(words.postingDay)}${first}${second}${when(words.weekLater, "later")}${later.join("")}</section>`;
};

const ways = (t: Texts) => {
  const { ways: words } = t.friends;
  const facts = ({ origin, phone, online, earlier }: typeof words.number) =>
    `<dl class="facts-of-way">${each(
      [[words.origin, origin], [words.phone, phone], [words.online, online], [words.earlier, earlier]] as const,
      ([name, text]) => `<div><dt>${name}</dt><dd>${text}</dd></div>`,
    )}</dl>`;
  const way = (one: typeof words.number, art: string, eva: string) =>
    frame(
      scene({ art, height: 250, paper: WEEK_LATER, about: one.picture, labels: [{ text: eva, x: 82, y: 26 }, { text: t.people.tom, x: 326, y: 26 }] }),
      one.title,
      facts(one),
    );
  return `<section>${title(words.title, words.text)}<div class="frames two">${way(words.number, story.byNumber, t.people.evaNotHere)}${way(words.friend, story.byFriend, t.people.eva)}</div>${underTheHood(t, {
    words,
    formulas: [["K_C", 'HKDF-SHA256(ikm = seed, salt = "vextr/v1", info = "circle/" + hex(M.pk), len = 32)']],
    protocol: [spec.friends, spec.offers],
    code: [core("friend"), core("friend-message"), core("epoch"), core("circle")],
    standards: [nip(59), rfc(5869)],
  })}</section>`;
};

const limits = (t: Texts) => {
  const { limits: words } = t.friends;
  const list = [
    [story.alone.contactKey, words.evaKey],
    [server("#D27A60", "#A34630", "doc") + server("#A67DBB", "#875F9C", "doc"), words.directories],
    [server("#5AAAA7", "#378486", "check"), words.verifier],
    [server("#6C9BCB", "#4A78AB", "nodes"), words.relays],
    [`<div class="ghost">${avatar(cast.eva)}</div>`, words.vouch],
    [icon("alert"), words.early],
  ] as const;
  return `<section id="weak-points">${title(words.title, words.text)}<ul class="weak">${each(list, ([view, { title: name, text }]) => `<li><div class="sign">${view}</div><div><h3>${name}</h3><p>${text}</p></div></li>`)}</ul><p class="deeper">${link([words.protocol, file("docs/PROTOCOL.md", "8-what-this-does-not-hide")])}${link([words.services, file("docs/SERVICES.md", "new-numbers-per-verifier")])}</p></section>`;
};

const further = (language: Language, t: Texts) => {
  const { further: words } = t.friends;
  const standards = [
    [rfc(9497), "VOPRF", words.voprf],
    [rfc(5869), "HKDF", words.hkdf],
    [nip(44), "", words.nip44],
    [nip(59), "", words.nip59],
    [nip(99), "", words.nip99],
    [nip(98), "", words.nip98],
  ] as const;
  const button = (address: string, text: string) => `<a class="button tiled" href="${address}">${text}</a>`;
  return `<section>${title(words.title)}<dl class="standards">${each(standards, ([standard, name, text]) => `<div><dt>${link(standard)} ${name}</dt><dd>${text}</dd></div>`)}</dl><div class="buttons">${button(addressOf(language, "network"), words.network)}${button(source.protocol, words.protocol)}${button(source.services, words.services)}${button(source.code, words.code)}</div></section>`;
};

const opening = (t: Texts) => {
  const { friends: words } = t;
  const things = [
    [story.alone.box, words.things.box],
    [story.alone.offerKey, words.things.offerKey],
    [story.alone.note, words.things.note],
    [story.alone.contactKey, words.things.contactKey],
  ] as const;
  return `<div class="opening"><div><h1>${headline(words.title)}</h1><p class="asked-first">${words.question}</p><p class="lead">${words.answer}</p><p class="lead">${words.exceptions}</p><a class="further" href="#weak-points">${words.weakPoints}</a></div>${journeyPicture(t)}</div>
<section class="legend"><h2>${words.things.title}</h2><ul>${each(things, ([view, text]) => `<li>${view}<span>${text}</span></li>`)}</ul></section>`;
};

export const friendsPage = (language: Language, t: Texts, assets: Assets) => {
  const { friends: words } = t;
  const name = `${words.title} · Vextr`;
  return document(language, t, assets, {
    place: "friends",
    title: name,
    description: words.description,
    shareTitle: name,
    shareDescription: words.description,
    main: `${opening(t)}
${steps(t)}
${ways(t)}
${limits(t)}
${further(language, t)}
<section class="leave">${openApp(language, t.nav.openApp, "main")}<a class="button tiled" href="${addressOf(language, "front")}">${t.network.back}</a></section>
`,
  });
};
