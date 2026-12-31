import { p256 } from "@noble/curves/nist.js";
import type { PushAddress, UnifiedPush } from "@vextr/unified-push";

export const DISTRIBUTOR = "org.example.distributor";

export type Phone = UnifiedPush & { onWake(run: () => Promise<void>): void };

/** A push server and the phones that are connected to it, in this process. */
export function createPushServer() {
  const listeners = new Map<string, (letter: Uint8Array) => void>();
  const posted: string[] = [];
  let count = 0;

  const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
  const newAddress = (): PushAddress => ({
    url: `https://push.example.net/${++count}`,
    p256dh: base64url(p256.getPublicKey(p256.utils.randomSecretKey(), false)),
    auth: base64url(crypto.getRandomValues(new Uint8Array(16))),
  });

  /** Outlives the app, like what the native module stores. */
  function createPhone(): Phone {
    let chosen: string | null = null;
    let lastWake: number | null = null;
    const woken = new Set<string>();
    let run = async () => {};
    let isDue = false;
    let isRunning = false;
    let tell = () => {};
    const addresses = new Map<string, PushAddress>();
    /** Like `WakeWorker`: whatever arrives during a run starts one more after it. */
    async function wake(channel: string) {
      woken.add(channel);
      isDue = true;
      if (isRunning) return;
      isRunning = true;
      while (isDue && woken.size > 0) {
        isDue = false;
        await run();
      }
      isRunning = false;
    }
    const end = (channel: string) => {
      listeners.delete(addresses.get(channel)?.url ?? "");
      addresses.delete(channel);
    };
    return {
      distributors: () => [{ id: DISTRIBUTOR, name: "Distributor" }],
      use(next) {
        if (next === chosen) return;
        for (const channel of addresses.keys()) end(channel);
        chosen = next;
        lastWake = null;
      },
      register(channels) {
        for (const channel of addresses.keys()) if (!channels.includes(channel)) end(channel);
        if (!chosen) return;
        for (const channel of channels.filter((name) => !addresses.has(name))) {
          setTimeout(() => {
            const address = newAddress();
            addresses.set(channel, address);
            listeners.set(address.url, () => {
              lastWake = Math.floor(Date.now() / 1000);
              void wake(channel);
            });
            tell();
          }, 10);
        }
      },
      addresses: () => Object.fromEntries(addresses),
      onAddresses(listener) {
        tell = listener;
      },
      lastWake: () => lastWake,
      woken: () => [...woken],
      forgetWoken: () => woken.clear(),
      onWake(next) {
        run = next;
      },
    };
  }

  return {
    createPhone,
    /** Where a letter went, in this order. */
    posted,
    async post(url: string, letter: Uint8Array): Promise<number> {
      posted.push(url);
      const receive = listeners.get(url);
      receive?.(letter);
      return receive ? 201 : 410;
    },
  };
}
