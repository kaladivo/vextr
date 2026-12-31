import type { Person } from "./person";

/** What the QR code and the link of this person say. */
export function readInvite(person: Person): string {
  const code = person.invites.useMyCode();
  if (code.state === "ready") return code.link;
  if (code.state !== "used") throw new Error("No code");
  person.invites.newCode();
  return readInvite(person);
}
