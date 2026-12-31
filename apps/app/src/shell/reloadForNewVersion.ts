/** Time for the last change to reach the database. The user may just have pressed "Publish offer". */
const SAVING = 500;

/** After a deployment the scripts of the old version are gone, and a tab that is still open would show an empty page. */
async function reloadIfGone({ target }: Event) {
  if (!(target instanceof HTMLScriptElement)) return;
  const { ok, status } = await fetch(target.src);
  if (ok || status === 404) setTimeout(() => location.reload(), SAVING);
}

const reloadWhenOnline = () => addEventListener("online", () => location.reload(), { once: true });

// Errors of scripts do not bubble.
addEventListener("error", (event) => void reloadIfGone(event).catch(reloadWhenOnline), true);
