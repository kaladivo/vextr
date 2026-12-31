import { type IconName, icons } from "../../../app/src/ui/icons";
import { draw } from "./draw";
import { cast } from "./people";
import { at, stand, thread } from "./scenes";
import { serverBox } from "./things";

/** The pictures of the page about friends of friends. A thing looks the same in all of them. */
export const WIDTH = 400;
export const HEIGHT = 330;
export const TALL = 400;

type Pair = readonly [left: string, right: string];

/** A key and the lock it opens have the same colours. */
const OFFER: Pair = ["#F0B23F", "#FCCD6C"];
const CONTACT: Pair = ["#D27A60", "#A67DBB"];
const FRIEND: Pair = ["#5AAAA7", "#84C9C4"];

const LEFT_OF_KEY = "M0-14A14 14 0 0 0-5 13.1V46H0V5A5 5 0 0 1 0-5Z";
const RIGHT_OF_KEY = "M0-14A14 14 0 0 1 5 13.1V28H12V34H5V39H10V45H5V46H0V5A5 5 0 0 0 0-5Z";

const leftPart = (colour: string) => `<path d="${LEFT_OF_KEY}" fill="${colour}"/>`;
const rightPart = (colour: string) => `<path d="${RIGHT_OF_KEY}" fill="${colour}"/>`;

/** Hangs from its ring at 0, 0. */
const key = ([left, right]: Pair) => leftPart(left) + rightPart(right);

const sign = (name: IconName, colour: string, size: number) =>
  `<g transform="translate(${-size / 2} ${-size / 2}) scale(${size / 24})" color="${colour}">${draw(icons[name])}</g>`;

const padlock = ([left, right]: Pair, isOpen = false) =>
  `<path d="M-6.500-6V-12A6.500 6.500 0 0 1 6.500-12V-6" fill="none" stroke="#8A7A60" stroke-width="3.600"${isOpen ? ' transform="translate(1 -3) rotate(24 6.500 -6)"' : ""}/><path d="M0-8H-9A3 3 0 0 0-12-5V8A3 3 0 0 0-9 11H0Z" fill="${left}"/><path d="M0-8H9A3 3 0 0 1 12-5V8A3 3 0 0 1 9 11H0Z" fill="${right}"/><path d="M-1.300 1.500-2.200 6.500H2.200L1.300 1.500Z" fill="#141414"/><circle cy="0" r="2.600" fill="#141414"/>`;

/** What the offer says, on a sheet of paper. */
const sheet = `<path d="M-22-58H16L24-50V0H-22Z" fill="#FFF8EA"/><path d="M16-58V-50H24Z" fill="#D9C7A6"/>${at(0, -41, sign("bitcoin", "#A34630", 20))}<path d="M-13-24H14M-13-16H6" stroke="#D9C7A6" stroke-width="4" stroke-linecap="round"/>`;

/** Boxes and notes stand on 0, 0. */
const box = `<path d="M0-40H-34V-4A4 4 0 0 0-30 0H0Z" fill="#C4935F"/><path d="M0-40H34V-4A4 4 0 0 1 30 0H0Z" fill="#A5764A"/><path d="M0-54H-34A4 4 0 0 0-38-50V-38H0Z" fill="#DBAE7C"/><path d="M0-54H34A4 4 0 0 1 38-50V-38H0Z" fill="#BC8B59"/>${at(0, -30, padlock(OFFER))}`;

const openBox = `<path d="M-34-40L-40-66A4 4 0 0 1-36-71L30-79A4 4 0 0 1 35-76L34-40Z" fill="#7D5633"/>${at(0, -18, sheet)}<path d="M0-40H-34V-4A4 4 0 0 0-30 0H0Z" fill="#C4935F"/><path d="M0-40H34V-4A4 4 0 0 1 30 0H0Z" fill="#A5764A"/>${at(0, -24, padlock(OFFER, true))}`;

const note = `<path d="M0-40H-26A4 4 0 0 0-30-36V-4A4 4 0 0 0-26 0H0Z" fill="#F7E8C9"/><path d="M0-40H26A4 4 0 0 1 30-36V-4A4 4 0 0 1 26 0H0Z" fill="#EAD7B0"/><path d="M-29-39L0-15L29-39A4 4 0 0 0 26-40H-26A4 4 0 0 0-29-39Z" fill="#CDB68B"/>${at(0, -15, padlock(CONTACT))}`;

const openNote = `<path d="M-29-39L0-63L29-39Z" fill="#CDB68B"/>${at(0, -64, key(OFFER), 0.9)}<path d="M0-40H-26A4 4 0 0 0-30-36V-4A4 4 0 0 0-26 0H0Z" fill="#F7E8C9"/><path d="M0-40H26A4 4 0 0 1 30-36V-4A4 4 0 0 1 26 0H0Z" fill="#EAD7B0"/>${at(0, -13, padlock(CONTACT, true), 0.95)}`;

const phoneWith = (screen: string, content: string) =>
  `<rect x="-19" y="-32" width="38" height="64" rx="8" fill="#141414"/><rect x="-16" y="-29" width="32" height="58" rx="5.500" fill="${screen}"/>${content}`;

const phone = phoneWith("#FFF1D4", '<path d="M-9-17H9M-9-8H4M-9 1H7" stroke="#D9A441" stroke-width="4" stroke-linecap="round"/>');

const sleeping = phoneWith("#2D2D2B", '<path d="M3-9A10 10 0 1 0 9 6A8.500 8.500 0 0 1 3-9Z" fill="#B7B7B1"/>');

const snore =
  '<path d="M0 0H8L0 10H8M11-19H22L11-6H22" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>';

/** Tom's confirmation. It holds his number only as a hash. */
const pass = `<rect x="-36" y="-24" width="72" height="48" rx="7" fill="#FFF8EA"/><path d="M0-24H29A7 7 0 0 1 36-17V17A7 7 0 0 1 29 24H0Z" fill="#EFE1C4"/><circle cx="-16" r="13" fill="#378486"/>${at(-16, 0, sign("check", "#FFF8EA", 17))}<path d="M5-8H26M5 0H20M5 8H24" stroke="#C4B08C" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 7"/>`;

/** Eva's number under a random mask. */
const masked = `<rect x="-42" y="-17" width="84" height="34" rx="9" fill="#141414"/>${[..."3142435123414325"].map((size, index) => `<rect x="${-34 + (index % 8) * 8.700}" y="${index < 8 ? -9 : 2}" width="7" height="7" rx="1.500" fill="#F7F7F4" opacity="${Number(size) / 5}"/>`).join("")}`;

const COUNTER = 238;
const SHELF = 316;

/** Relays keep things on this counter. What lies there stays there from picture to picture. */
const counter = (things: string) =>
  `<path d="M0 ${COUNTER}H${WIDTH}V${2 * TALL}H0Z" fill="var(--counterFront)"/><path d="M0 ${COUNTER}H${WIDTH}V${COUNTER + 9}H0Z" fill="var(--counterTop)"/>${at(14, 254, serverBox("#6C9BCB", "#4A78AB", "nodes"), 0.8)}${things}`;

const noteThere = (art: string) => at(218, SHELF, art, 1.15);
const boxThere = (art: string) => at(338, SHELF, art, 1.2);
const waiting = noteThere(note) + boxThere(box);

const ghost = (art: string) => `<g class="ghost">${art}</g>`;
const dots = (path: string) => `<path d="${path}" class="given"/>`;

const PHONE = 203;

const you = (x: number) => stand(cast.you, x, 50, 192) + at(x, PHONE, phone);
const youAsleep = stand(cast.you, 74, 50, 192) + at(74, PHONE, sleeping) + at(125, 146, snore);
const tom = (x: number) => stand(cast.tom, x, 50, 192);
const eva = (x: number) => ghost(stand(cast.eva, x, 46, 196));

/** Comes from `x`, `y` away when the picture scrolls into view. */
const comes = (x: number, y: number, art: string) => `<g class="comes" style="--x:${x}px;--y:${y}px">${art}</g>`;

export const journey =
  eva(200) + youAsleep + tom(326) + at(326, PHONE, phone) + thread([93, 206], [200, 192], [307, 206]) + counter(waiting);

export const post =
  you(84) +
  dots("M108 186Q210 60 318 128") +
  thread([84, 215], [186, 164]) +
  at(186, 164, key(OFFER), 1.3) +
  comes(-240, -10, at(338, 218, sheet, 1.35)) +
  counter(boxThere(box));

export const hide =
  eva(322) +
  stand(cast.you, 84, 50, 192) +
  at(56, PHONE, phone) +
  at(102, 176, key(CONTACT), 1.1) +
  dots("M122 206Q144 226 166 220") +
  at(204, COUNTER, openNote, 1.2) +
  counter(comes(-38, -76, noteThere(note)) + boxThere(box));

export const confirm =
  youAsleep +
  tom(206) +
  at(206, PHONE, phone) +
  dots("M340 124Q342 206 230 210") +
  at(296, 34, serverBox("#5AAAA7", "#378486", "check"), 1) +
  comes(4, -60, at(328, 180, pass, 1.1)) +
  counter(waiting);

export const lookUp =
  ghost(stand(cast.eva, 342, 246, 132)) +
  stand(cast.you, 58, 246, 132) +
  at(40, 350, sleeping, 0.72) +
  at(92, 292, snore, 0.72) +
  at(84, 340, key(CONTACT), 0.9) +
  dots("M200 230V92M154 70H112M246 70H288M66 124Q66 230 176 286M334 124Q334 230 224 286") +
  at(18, 28, serverBox("#D27A60", "#A34630", "doc"), 1) +
  at(290, 28, serverBox("#A67DBB", "#875F9C", "doc"), 1) +
  stand(cast.tom, 200, 158, 204) +
  comes(0, 120, at(200, 70, masked, 1.1)) +
  comes(-24, -70, at(92, 172, leftPart(CONTACT[0]), 1.3)) +
  comes(24, -70, at(308, 172, rightPart(CONTACT[1]), 1.3)) +
  at(200, 312, key(CONTACT), 1.5);

export const open =
  youAsleep +
  tom(206) +
  at(180, PHONE, phone) +
  at(224, 176, key(CONTACT), 1.1) +
  comes(-20, 78, at(290, COUNTER, openNote)) +
  comes(-4, 78, at(358, COUNTER, openBox)) +
  counter(waiting);

export const byNumber =
  ghost(stand(cast.eva, 74, 46, 180)) +
  dots("M242 84Q272 96 288 150M242 180H300") +
  stand(cast.tom, 326, 46, 180) +
  at(158, 48, serverBox("#D27A60", "#A34630", "doc"), 0.9) +
  at(158, 144, serverBox("#A67DBB", "#875F9C", "doc"), 0.9) +
  at(326, 180, key(CONTACT), 1.2);

export const byFriend =
  stand(cast.eva, 74, 46, 180) +
  stand(cast.tom, 326, 46, 180) +
  dots("M96 194H302") +
  at(74, 194, phone) +
  at(326, 194, phone) +
  at(200, 164, key(FRIEND), 1.3);

const small = (view: string, art: string) => `<svg viewBox="${view}" aria-hidden="true">${art}</svg>`;

/** One thing without a scene. */
export const alone = {
  box: small("-38 -54 76 54", box),
  offerKey: small("-20 -16 40 64", key(OFFER)),
  note: small("-30 -46 60 52", note),
  contactKey: small("-20 -16 40 64", key(CONTACT)),
};
