import type { Preferences } from "@/model";

/** A phone starts with its splash screen, which follows the system. */
export const lastAppearance = (): Preferences["appearance"] => "system";
export const keepAppearance = (_appearance: Preferences["appearance"]) => {};
