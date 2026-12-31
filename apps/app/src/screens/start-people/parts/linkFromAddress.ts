/** The address that opened the page, which can be an invite. */
export const linkFromAddress = location.href;

// Whoever has the part behind the # can use the invite, and addresses stay in the history. The router writes back what
// it has read, so `index.ts` runs this before it.
if (location.hash) history.replaceState(history.state, "", location.pathname);

// With another invite in the same tab, only the part behind the # changes, and the browser does not load the page again.
addEventListener("hashchange", () => location.reload());
