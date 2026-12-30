import { cs } from "./cs";
import { type Copy, en, type Plural } from "./en";
import { number } from "./number";
import { sk } from "./sk";

export type Language = "en" | "cs" | "sk";

export const copies: Readonly<Record<Language, Copy>> = { en, cs, sk };

type Texts = typeof en;
type PluralText = { readonly other: string };

type IsPlural<T> = T extends PluralText ? ([keyof T] extends [keyof Plural] ? true : false) : false;

type KeysOf<T> = {
  [K in keyof T & string]: T[K] extends string ? K : IsPlural<T[K]> extends true ? K : `${K}.${KeysOf<T[K]>}`;
}[keyof T & string];

/** Every text of the app, for example "market.empty.noPeople.title". */
export type TextKey = KeysOf<Texts>;

type TextAt<T, K extends string> = K extends `${infer Head}.${infer Rest}`
  ? Head extends keyof T
    ? TextAt<T[Head], Rest>
    : never
  : K extends keyof T
    ? T[K]
    : never;

type NamesIn<S> = S extends `${string}{${infer Name}}${infer Rest}` ? Name | NamesIn<Rest> : never;

type VariablesOf<Text> = Text extends string ? NamesIn<Text> : "count" | NamesIn<Text[keyof Text]>;

export type Variables<K extends TextKey, Value = string | number> = {
  readonly [Name in VariablesOf<TextAt<Texts, K>>]: Name extends "count" ? number : Value;
};

export type VariableArguments<K extends TextKey, Value = string | number> = [VariablesOf<TextAt<Texts, K>>] extends [
  never,
]
  ? []
  : [variables: Variables<K, Value>];

const pluralForm = (language: Language, count: number): keyof Plural => {
  if (count === 1) return "one";
  if (language === "en") return "other";
  if (!Number.isInteger(count)) return "many";
  return count >= 2 && count <= 4 ? "few" : "other";
};

const NBSP = "\u00a0";

/** Keeps amounts with their unit, one-letter prepositions with their word, and a dash with the amount before it. */
export const keepTogether = (text: string) =>
  text
    .replace(/(\d) (?=\d{3}(?!\d)|Kč|€|\$|%|BTC|km\b)/g, `$1${NBSP}`)
    .replace(/ –/g, `${NBSP}–`)
    .replace(/(^|[ (\u00a0])([vszkouVSZKOU]) (?=\S)/g, `$1$2${NBSP}`);

/** A Czech date ends with a dot, also at the end of a sentence. */
const oneDot = (text: string) => text.replace(/(\d\.)\.(?!\.)/g, "$1");

type Node = string | Plural | { readonly [key: string]: Node };

const isPlural = (node: Node): node is Plural => typeof node === "object" && typeof node.other === "string";

const template = (language: Language, key: string, count: unknown): string => {
  let node: Node = copies[language];
  for (const part of key.split(".")) {
    if (typeof node === "string") return key;
    node = (node as { readonly [key: string]: Node })[part] ?? key;
  }
  if (typeof node === "string") return node;
  if (!isPlural(node)) return key;
  return node[pluralForm(language, Number(count))] ?? node.other;
};

const VARIABLE = /\{(\w+)\}/;

export type Translate = {
  <K extends TextKey>(key: K, ...args: VariableArguments<K>): string;
  /** The same text with elements in place of its variables, for one bold number in a sentence. */
  rich: <K extends TextKey, Element>(
    key: K,
    ...args: VariableArguments<K, Element | string | number>
  ) => ReadonlyArray<Element | string>;
};

export const createTranslate = (language: Language): Translate => {
  const pieces = <Element>(key: TextKey, variables: Readonly<Record<string, Element | string | number>>) =>
    template(language, key, variables.count)
      .split(VARIABLE)
      .map((piece, index) => {
        if (index % 2 === 0) return piece;
        const value = variables[piece];
        if (value === undefined) return `{${piece}}`;
        return typeof value === "number" ? number(language, value) : value;
      });

  const translate = <K extends TextKey>(key: K, ...[variables]: VariableArguments<K>) =>
    keepTogether(oneDot(pieces<string>(key, variables ?? {}).join("")));

  const rich = <K extends TextKey, Element>(key: K, ...[variables]: VariableArguments<K, Element | string | number>) =>
    pieces<Element>(key, variables ?? {}).map((piece) => (typeof piece === "string" ? keepTogether(piece) : piece));

  return Object.assign(translate, { rich });
};
