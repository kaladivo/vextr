import type { Person } from "./person";

/** What the QR code of this person says. `asLink`: the web address of the same code. */
export function readInvite(person: Person, asLink = false): string {
  const code = person.invites.useMyCode();
  if (code.state === "ready") return asLink ? code.link : code.qr;
  if (code.state !== "used") throw new Error("No code");
  person.invites.newCode();
  return readInvite(person, asLink);
}
