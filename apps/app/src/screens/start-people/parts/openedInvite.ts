const KEY = "vextr-invite";

let opened = "";

/**
 * Hands an invite to its page. It does not go into the address, because whoever has the link of a club is a member, and
 * addresses stay in the history of the browser. This tab keeps it, because phones reload pages on their own.
 */
export const inviteRoute = (link: string) => {
  opened = link;
  globalThis.sessionStorage?.setItem(KEY, link);
  return "/invite" as const;
};

export const openedInvite = () => opened || (globalThis.sessionStorage?.getItem(KEY) ?? "");
