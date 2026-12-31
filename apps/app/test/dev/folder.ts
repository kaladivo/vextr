import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Config } from "@/engine/config";

export const DEFAULT_PORT = "4700";

/** Everything a stack keeps. Stacks on other ports have their own. */
export const folderOf = (port: string) => join(import.meta.dir, "../../../../.dev", port);

const readJson = <T>(file: string): T | null => (existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : null);

/** What the app gets as `EXPO_PUBLIC_VEXTR`. */
export const configFile = (port: string) => join(folderOf(port), "config.json");
export const readStack = (port: string) => readJson<Config>(configFile(port));

export type People = {
  readonly count: number;
  readonly seed: number;
  /** Null until all of them are done. */
  readonly people: readonly { readonly name: string; readonly recoveryKey: string; readonly number: string | null; readonly friends: readonly string[]; readonly offers: readonly string[] }[] | null;
};
export const peopleFile = (port: string) => join(folderOf(port), "people.json");
export const readPeople = (port: string) => readJson<People>(peopleFile(port));
export const writePeople = (port: string, people: People) => writeFileSync(peopleFile(port), JSON.stringify(people, null, 2));
