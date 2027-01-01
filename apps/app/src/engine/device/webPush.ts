import { base64urlnopad } from "@scure/base";
import { fetchVapidKey } from "@vextr/service-client";
import type { PushAddress, UnifiedPush } from "@vextr/unified-push";
import { readConfig } from "../config";

const BROWSER = "browser";
/** Known at once at the next start, or the push service would be told that everything ended. */
const STORED = "vextr.push";

let isChosen = false;
let isWanted = false;
let channels: readonly string[] = [];
let tell = () => {};

function store(address: PushAddress | null) {
  if (address) localStorage.setItem(STORED, JSON.stringify(address));
  else localStorage.removeItem(STORED);
  tell();
}

async function subscribe() {
  const { pushManager } = await navigator.serviceWorker.ready;
  const before = await pushManager.getSubscription();
  if (!isWanted) return void (await before?.unsubscribe());
  const applicationServerKey = await fetchVapidKey(readConfig().pushService);
  const keyBefore = before?.options.applicationServerKey;
  if (!keyBefore || base64urlnopad.encode(new Uint8Array(keyBefore)) !== applicationServerKey) {
    // The browser refuses while there is an address for another key.
    await before?.unsubscribe();
    store(null);
  }
  const { endpoint, keys } = (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })).toJSON();
  if (isWanted) store(endpoint && keys?.p256dh && keys.auth ? { url: endpoint, p256dh: keys.p256dh, auth: keys.auth } : null);
}

let last: Promise<void> = Promise.resolve();
function update() {
  isWanted = isChosen && channels.length > 0;
  if (!isWanted) store(null);
  last = last.then(subscribe).catch(() => {});
}

/** The browser as the only distributor. It has one address for all channels. An iPhone has this only in the installed app. */
export const webPush: UnifiedPush | null =
  "PushManager" in globalThis && "serviceWorker" in navigator
    ? {
        distributors: () => [{ id: BROWSER, name: "" }],
        use(distributor) {
          isChosen = distributor === BROWSER;
          if (!isChosen) update();
        },
        register(names) {
          channels = names;
          if (isChosen) update();
        },
        addresses() {
          const stored = localStorage.getItem(STORED);
          const address = stored && (JSON.parse(stored) as PushAddress);
          return address ? Object.fromEntries(channels.map((channel) => [channel, address])) : {};
        },
        onAddresses(listener) {
          tell = listener;
        },
        settled: () => last,
        lastWake: () => null,
        woken: () => [],
        forgetWoken() {},
      }
    : null;
