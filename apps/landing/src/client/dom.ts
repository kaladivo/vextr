export const all = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document) => [
  ...root.querySelectorAll<T>(selector),
];

export const one = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T => {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`Nothing matches ${selector}`);
  return found;
};

export const numberIn = (element: Element, property: string) =>
  Number.parseFloat(getComputedStyle(element).getPropertyValue(property));

export const isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
