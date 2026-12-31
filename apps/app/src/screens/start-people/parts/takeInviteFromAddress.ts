import { inviteRoute } from "./openedInvite";

// The router would write the address back into the history, so `index.ts` runs this before it.
if (/^\/(friend|club)\/?$/.test(location.pathname)) history.replaceState(null, "", inviteRoute(location.href));
