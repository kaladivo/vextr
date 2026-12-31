/**
 * Words that clearly name goods no offer may have, in English, Czech and Slovak and without accents. A star stands for
 * any ending. A word that also names something allowed is left out: "escort" is a car, and a box may be "od munice".
 */
const FORBIDDEN = [
  "cocaine kokain* heroin heroinu heroinem methamphet* metamfet* pervitin* mdma fentanyl* marihuan* marijuana mephedron* mefedron*",
  "streliv*",
  "pornogra* prostitu*",
]
  .join(" ")
  .split(" ");

const pattern = new RegExp(`^(${FORBIDDEN.join("|").replaceAll("*", "\\p{L}*")})$`, "u");
const plain = (word: string) => word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The first one as it was typed. */
export const forbiddenWord = (text: string): string | null =>
  text.normalize("NFC").match(/\p{L}+/gu)?.find((word) => pattern.test(plain(word))) ?? null;
