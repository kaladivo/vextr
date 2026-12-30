import type { Href } from "expo-router";

let opened = "";

/**
 * Hands an invite to its page. It does not go into the address, because whoever has the link of a club is a member, and
 * addresses stay in the history of the browser.
 */
export const inviteRoute = (link: string): Href => {
  opened = link;
  return "/invite";
};

export const openedInvite = () => opened;
