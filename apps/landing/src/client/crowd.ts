import { type Point, route } from "../route";
import { all, numberIn, one } from "./dom";

type Knot = { readonly pin: Point; readonly top: number };
/** What the page tells about someone you can reach in the crowd. */
export type Person = Knot & { readonly text: string; readonly via?: Knot & { readonly name: string } };

const EDGE = 14;
const FIELD_MIDDLE = 1000;

/** Shows the way to a person when somebody points at them. Returns what to call when the window changes. */
export const startCrowd = () => {
  const people: readonly (Person | null)[] = JSON.parse(one("#people").textContent);
  const field = one(".field");
  const line = one<SVGPathElement>(".route", field);
  const knots = one<SVGGElement>(".knots", field);
  const tip = one(".tip.full", field);
  const viaName = one(".tip.via", field);
  const offers = all(".tip.offered", field);
  const you = one(".tip.you", field);
  const first = Number(field.dataset.first);
  const beginning = line.getPointAtLength(0);
  const start: Point = [beginning.x, beginning.y];
  let shown = first;

  const scale = () => numberIn(field, "--k");

  const isInside = ([x]: Point) => Math.abs(x - FIELD_MIDDLE) * scale() < innerWidth / 2 - EDGE;

  const isReachable = (index: number) => {
    const person = people[index];
    return !!person && isInside(person.pin) && (!person.via || isInside(person.via.pin));
  };

  /** Moves a label over the person at `x`, or as near as the window allows. Returns how far it is off. */
  const place = (label: HTMLElement, x: number) => {
    const room = Math.max(0, innerWidth / 2 - label.offsetWidth / 2 - EDGE) / scale();
    const left = Math.min(FIELD_MIDDLE + room, Math.max(FIELD_MIDDLE - room, x));
    label.style.left = `${left}px`;
    return (x - left) * scale();
  };

  const placeTip = (x: number) => {
    const half = tip.offsetWidth / 2;
    const tail = place(tip, x);
    tip.style.setProperty("--tail", `${Math.max(20 - half, Math.min(half - 20, tail))}px`);
  };

  const hideCovered = () => {
    const covers = [tip, viaName, you].map((label) => label.getBoundingClientRect());
    for (const offer of offers) {
      const person = people[Number(offer.dataset.person)];
      if (!person) continue;
      place(offer, person.pin[0]);
      const box = offer.getBoundingClientRect();
      const isCovered = covers.some(
        (cover) =>
          box.right > cover.left - 4 && box.left < cover.right + 4 && box.bottom > cover.top && box.top < cover.bottom,
      );
      offer.classList.toggle("covered", isCovered || !isInside(person.pin));
    }
  };

  const show = (index: number) => {
    const person = people[index];
    if (!person) return;
    shown = index;
    const next = route(person.via ? [start, person.via.pin, person.pin] : [start, person.pin]);
    line.setAttribute("d", next.line);
    knots.innerHTML = next.knots;
    line.classList.remove("draw");
    line.getBoundingClientRect();
    line.classList.add("draw");

    for (const offer of offers) offer.hidden = offer.dataset.person === String(index);
    viaName.hidden = !person.via;
    if (person.via) {
      viaName.textContent = person.via.name;
      viaName.style.left = `${person.via.pin[0]}px`;
      viaName.style.top = `${person.via.top - 11}px`;
    }

    const tag = field.querySelector(`.offered[data-person="${index}"] .tag`);
    tip.replaceChildren(person.text, ...(tag ? [tag.cloneNode(true)] : []));
    tip.classList.toggle("alone", !tag);
    tip.style.top = `${person.top - 8}px`;
    placeTip(person.pin[0]);
    hideCovered();
  };

  const pick = ({ target }: Event) => {
    const person = target instanceof Element && target.closest<SVGElement | HTMLElement>("[data-person]");
    const index = person ? Number(person.dataset.person) : shown;
    if (index !== shown && isReachable(index)) show(index);
  };

  field.addEventListener("click", pick);
  if (matchMedia("(hover: hover)").matches) {
    field.addEventListener("pointerover", pick);
    field.addEventListener("pointerleave", () => shown !== first && show(first));
  }

  return () => {
    for (const person of all<SVGGElement>(".reach", field))
      person.classList.toggle("far", !isReachable(Number(person.dataset.person)));
    if (shown !== first && !isReachable(shown)) return show(first);
    placeTip(people[shown]?.pin[0] ?? FIELD_MIDDLE);
    hideCovered();
  };
};
