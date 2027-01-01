import { DAY, invalidRequest } from "@vextr/server-kit";
import type { PushConfig } from "./config";

/** The name stands for a channel of the phone. Only the phone knows for which one. */
const ADDRESS = /^expo:(Expo(?:nent)?PushToken\[[\w-]{1,100}\])\/([\w-]{1,64})$/;
/** All that a phone may ask for. The language is the one of a fixed text, which an iPhone shows by itself. */
const LETTERS = ["android", "ios", "ios:en", "ios:cs", "ios:sk"];
const TEXTS: Record<string, string> = {
  en: "Something new in Vextr",
  cs: "V aplikaci Vextr je něco nového",
  sk: "V aplikácii Vextr je niečo nové",
};
const TIMEOUT_MS = 5000;

interface Ticket {
  status: string;
  details?: { error?: string };
}

export const isExpoAddress = (address: string): boolean => ADDRESS.test(address);

export function checkExpoLetter(letter: Uint8Array): Uint8Array {
  if (!LETTERS.includes(Buffer.from(letter).toString()))
    throw invalidRequest(`letter must be the base64 of ${LETTERS.join(", ")}`);
  return letter;
}

export function messageFor(address: string, letter: Uint8Array, showsText: boolean) {
  const [, to, wake] = ADDRESS.exec(address) ?? [];
  const message = { to, data: { wake }, ttl: DAY };
  const [platform, language = ""] = Buffer.from(letter).toString().split(":");
  if (platform === "android") return { ...message, priority: "high" };
  const title = showsText ? TEXTS[language] : undefined;
  return title
    ? { ...message, contentAvailable: true, priority: "high", title, collapseId: "chats" }
    : { ...message, contentAvailable: true, priority: "normal" };
}

/** Returns `ok`, the error that Expo names, or the status when it took nothing. */
export async function postToExpo(
  { server, accessToken, showsText }: PushConfig["expo"],
  address: string,
  letter: Uint8Array,
): Promise<number | string> {
  const response = await fetch(server, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      "Content-Type": "application/json",
      ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
    },
    body: JSON.stringify([messageFor(address, letter, showsText)]),
  });
  if (!response.ok) return response.status;
  const { data } = (await response.json()) as { data: [Ticket] };
  return data[0].details?.error ?? data[0].status;
}
