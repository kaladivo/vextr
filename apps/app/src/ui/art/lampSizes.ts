export type LampName = "stall" | "spot";

export const SCENE_WIDTH = 450;
/** The part of the scene that a 390 phone shows. */
export const SCENE_LEFT = -46;
export const lampHeights: Readonly<Record<LampName, number>> = { stall: 336, spot: 318 };
