import { type IconName, icons } from "../../../app/src/ui/icons";
import { draw } from "./draw";

export const logoMark = (ink: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="11.5" r="7.5" fill="#FCCD6C"/><path d="M23 45L4.5 9.5A1.6 1.6 0 0 1 6 7.2C15 7.5 21.5 14 23 25ZM25 45L43.5 9.5A1.6 1.6 0 0 0 42 7.2C33 7.5 26.5 14 25 25Z" fill="${ink}"/></svg>`;

/** The icon of the app: the mark on a dark tile. */
export const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="#0A0A0A"/><svg x="6" y="6" width="36" height="36" viewBox="0 0 48 48">${logoMark("#F7F7F4")}</svg></svg>`;

const arrow = (path: string) =>
  `<svg viewBox="0 0 10 28" preserveAspectRatio="none" aria-hidden="true"><path d="${path}" fill="currentColor"/></svg>`;

export const arrowOut = arrow(
  "M0 0H1.2a2.5 2.5 0 0 1 2 1L9.4 12.8a2.2 2.2 0 0 1 0 2.4L3.2 27a2.5 2.5 0 0 1-2 1H0z",
);
export const arrowIn = arrow(
  "M10 0H2.4A1.4 1.4 0 0 0 1.2 2.1L7 12.8a2.2 2.2 0 0 1 0 2.4L1.2 25.9A1.4 1.4 0 0 0 2.4 28H10z",
);

export const bike =
  '<svg class="photo" viewBox="0 0 104 78" aria-hidden="true"><path d="M0 0H104V78H0Z" fill="#F2CDBD"/><path d="M0 58H104V78H0Z" fill="#E08A6E"/><g fill="none" stroke-linejoin="round" stroke-linecap="round"><g stroke="#33262A" stroke-width="3.5"><circle cx="29" cy="50" r="15"/><circle cx="75" cy="50" r="15"/></g><path d="M29 50L41 29H66L49 50ZM49 50L40 25M75 50L65 24" stroke="#1F6163" stroke-width="4"/><path d="M35 24.5H45M64 23H71Q76 24 73 30" stroke="#33262A" stroke-width="3.5"/></g></svg>';

const picture =
  '<path fill-rule="evenodd" d="M4 4H20A2 2 0 0 1 22 6V18A2 2 0 0 1 20 20H4A2 2 0 0 1 2 18V6A2 2 0 0 1 4 4ZM4.5 17H19.5L14.5 10L11 14.5L8.5 12ZM8 7A1.8 1.8 0 1 0 8 10.6A1.8 1.8 0 0 0 8 7Z"/>';

/** A box of 92 x 78 with a sign on it. */
export const serverBox = (left: string, right: string, sign: IconName | "picture") =>
  `<path d="M46 0H8A8 8 0 0 0 0 8V70A8 8 0 0 0 8 78H46Z" fill="${left}"/><path d="M46 0H84A8 8 0 0 1 92 8V70A8 8 0 0 1 84 78H46Z" fill="${right}"/><rect x="12" y="54" width="68" height="12" rx="4" fill="#141414" opacity=".32"/><circle cx="20" cy="60" r="3" fill="#FCCD6C"/><circle cx="30" cy="60" r="3" fill="#F2E3C2"/><g transform="translate(30 11) scale(1.35)" color="#FFF8EA" fill="#FFF8EA">${sign === "picture" ? picture : draw(icons[sign])}</g>`;

export const server = (...box: Parameters<typeof serverBox>) =>
  `<svg viewBox="0 0 92 78" aria-hidden="true">${serverBox(...box)}</svg>`;
