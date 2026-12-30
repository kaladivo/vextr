import { computed, effect, signal } from "@preact/signals-core";
import { DAY, MINUTE, unixNow } from "@vextr/core";
import type { Rate } from "@/model/prices";
import type { State } from "./state";
import { createLoop } from "./reactive";

const REFRESH = 10 * MINUTE;
/** An older price is worse than none. */
const MAX_AGE = DAY;

type Rates = Readonly<Record<string, number>>;

const numbers = (entries: readonly (readonly [string, unknown])[]): Rates =>
  Object.fromEntries(entries.map(([currency, value]) => [currency, Number(value)] as const).filter(([, value]) => value > 0));

const record = (value: unknown): Readonly<Record<string, unknown>> => (typeof value === "object" && value !== null ? { ...value } : {});

/** How to read the price of one bitcoin from each source. The first one that answers is used. */
const SOURCES: readonly { readonly host: string; readonly path: string; read(answer: unknown): Rates }[] = [
  {
    host: "api.coinbase.com",
    path: "/v2/exchange-rates?currency=BTC",
    read: (answer) => numbers(Object.entries(record(record(record(answer).data).rates))),
  },
  { host: "api.yadio.io", path: "/exrates/BTC", read: (answer) => numbers(Object.entries(record(record(answer).BTC))) },
  {
    host: "blockchain.info",
    path: "/ticker?cors=true",
    read: (answer) => numbers(Object.entries(record(answer)).map(([currency, price]) => [currency, record(price).last])),
  },
];

/** A server of the user is expected to answer like Coinbase. */
const sourceOf = (address: string) => SOURCES.find(({ host }) => host === new URL(address).host) ?? SOURCES[0];

export async function fetchRates(address: string): Promise<Rates> {
  const source = sourceOf(address);
  if (!source) return {};
  const response = await fetch(`${address}${source.path}`, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new TypeError(`HTTP ${response.status}`);
  return source.read(await response.json());
}

export function createPrices({ settings, config, minute }: State) {
  const sources = computed(() => settings.shared.get("priceSources") ?? config.priceSources);
  const states = signal<Readonly<Record<string, "connected" | "unreachable" | "error">>>({});
  const hasFailed = signal(false);

  async function refresh(): Promise<boolean> {
    for (const address of sources.peek()) {
      const rates = await fetchRates(address).catch(() => null);
      const isGood = rates !== null && Object.keys(rates).length > 0;
      states.value = { ...states.peek(), [address]: isGood ? "connected" : rates ? "error" : "unreachable" };
      if (!isGood) continue;
      settings.local.set("rates", { perBitcoin: rates, at: unixNow() });
      hasFailed.value = false;
      return true;
    }
    hasFailed.value = true;
    return false;
  }
  const loop = createLoop(refresh, { retry: 15_000 });

  const current = computed(() => {
    const rates = settings.local.get("rates");
    return rates && rates.at > minute.value - MAX_AGE ? rates : null;
  });

  return {
    sources,
    states,
    rateOf: (currency: string): number | null => current.value?.perBitcoin[currency] ?? null,
    rate(currency: string): Rate {
      const perBitcoin = current.value?.perBitcoin[currency];
      if (current.value && perBitcoin) return { state: "known", perBitcoin, at: current.value.at };
      return current.value || hasFailed.value ? { state: "unknown" } : { state: "loading" };
    },
    start: () =>
      effect(() => {
        void sources.value;
        if ((settings.local.get("rates")?.at ?? 0) < minute.value - REFRESH) loop.wake();
      }),
    stop() {
      loop.stop();
      hasFailed.value = false;
    },
  };
}
export type Prices = ReturnType<typeof createPrices>;
