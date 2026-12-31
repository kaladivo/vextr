import { batch } from "@preact/signals-core";
import { fitsMarket, parseRelayUrl, probeRelay, type RelayRoles } from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import { BlossomClient, fetchDirectoryDocument, secretKeySigner, type DirectoryDocument } from "@vextr/service-client";
import { done, fail, succeed } from "@/model/outcome";
import { type AddProblem, type DirectoryChange, type Network, type NetworkModel, type ServerKind, type ServerRow } from "@/model/network";
import type { DirectoryConfig } from "../config";
import { addressOf, isNetworkProblem } from "../directories";
import type { Parts } from "../parts";
import { fetchRates } from "../prices";
import { useValue, view } from "../reactive";
import { hasOneOperator } from "./myOffers";

type Kind = Exclude<ServerKind, "directories">;
type ListKind = Exclude<Kind, "relays">;
const SETTING = { sync: "syncRelays", photos: "photoServers", prices: "priceSources" } as const;
const CONNECT_TIMEOUT = 8000;
/** One alone could compute every circle. */
const MIN_DIRECTORIES = 2;
const CIRCLE_KEY = "tel/circle/1";
/** Of each kind, from one directory. More would only add connections. */
const MAX_NAMED_RELAYS = 3;

export function createNetwork({ state, relays, directories, photos, prices }: Parts) {
  const { settings, config, database } = state;
  const { verifier } = config;
  /** Directories that were looked at, with the keys that are used from now on. */
  const seen = new Map<string, DirectoryConfig>(config.directories.map((directory) => [addressOf(directory), directory]));

  const recommended: Record<Kind, () => readonly string[]> = {
    relays: () => [...new Set([...state.roles.value.market, ...state.roles.value.inbox])],
    sync: () => config.syncRelays,
    photos: () => config.photoServers,
    prices: () => config.priceSources,
  };
  /** What is in use. Own relays are added to the recommended ones, the other lists replace them. */
  const inUse: Record<Kind, () => readonly string[]> = {
    relays: () => [...new Set([...recommended.relays(), ...state.ownRelays.value.map(({ url }) => url)])],
    sync: () => settings.shared.get("syncRelays") ?? config.syncRelays,
    photos: () => photos.servers.value,
    prices: () => prices.sources.value,
  };

  function relayStatus(relay: string): ServerRow["status"] {
    const states = relays.status.value.filter((status) => status.relay === relay).map(({ state: connection }) => connection);
    if (states.includes("connected")) return "connected";
    if (states.includes("waiting")) return "unreachable";
    return states.includes("connecting") ? "connecting" : "idle";
  }
  function syncStatus(address: string): ServerRow["status"] {
    const found = database.value?.syncRelays.value.find((relay) => relay.address === address.replace(/\/$/, ""));
    if (!found || found.state === "connecting") return "connecting";
    return found.state === "syncing" || found.state === "synced" ? "connected" : found.state;
  }
  const statusOf: Record<Kind, (address: string) => ServerRow["status"]> = {
    relays: relayStatus,
    sync: syncStatus,
    photos: (address) => photos.states.value[address] ?? "idle",
    prices: (address) => prices.states.value[address] ?? "idle",
  };

  function rowsOf(kind: Kind): readonly ServerRow[] {
    const [known, all] = [recommended[kind](), inUse[kind]()];
    return all.map((address) => ({
      address,
      name: nameOf(address),
      status: statusOf[kind](address),
      recommended: known.includes(address),
      canRemove: kind === "relays" ? !known.includes(address) : all.length > 1,
    }));
  }

  const network = view((): Network => {
    const all = state.directories.value;
    return {
      servers: {
        relays: rowsOf("relays"),
        sync: rowsOf("sync"),
        photos: rowsOf("photos"),
        prices: rowsOf("prices"),
        directories: all.map((directory) => ({
          address: addressOf(directory),
          name: directory.domain,
          status: directories.states.value[directory.domain] ?? "connecting",
          recommended: config.directories.some(({ domain }) => domain === directory.domain),
          canRemove: all.length > MIN_DIRECTORIES,
        })),
      },
      verifier: { name: verifier.domain, status: directories.states.value[verifier.domain] ?? "connecting" },
      hasOneOperator: hasOneOperator([verifier, ...all]),
    };
  });

  /** Says what is wrong with a server, or null. */
  const check: Record<ListKind, (address: string) => Promise<AddProblem | null>> = {
    sync: (address) => tryToConnect(address),
    async photos(address) {
      const client = new BlossomClient({ domain: new URL(address).hostname, baseUrl: address });
      const [bytes, key] = [crypto.getRandomValues(new Uint8Array(64)), crypto.getRandomValues(new Uint8Array(32))];
      return client.upload(bytes, secretKeySigner(key)).then(() => null, problemOf);
    },
    prices: (address) => fetchRates(address).then((rates) => (Object.keys(rates).length > 0 ? null : "unsupported"), problemOf),
  };

  async function addRelay(url: string): Promise<AddProblem | null> {
    const probe = await probeRelay(secp, url);
    if (!probe.usable || probe.access === "broken") return probe.info || probe.usable ? "unsupported" : "unreachable";
    settings.shared.set("relays", [...state.ownRelays.peek(), { url, market: fitsMarket(probe) }]);
    return null;
  }

  async function addToList(kind: ListKind, address: string): Promise<AddProblem | null> {
    const problem = await check[kind](address);
    if (!problem) settings.shared.set(SETTING[kind], [...inUse[kind](), address]);
    return problem;
  }

  function rowOf(directory: DirectoryConfig, change: DirectoryChange["rows"][number]["change"]) {
    return { address: addressOf(directory), name: directory.domain, change };
  }

  function changeTo(next: readonly DirectoryConfig[]): DirectoryChange {
    const before = state.directories.peek();
    const isIn = (list: readonly DirectoryConfig[], { domain }: DirectoryConfig) => list.some((other) => other.domain === domain);
    const added = next.filter((directory) => !isIn(before, directory));
    const known = recommended.relays();
    return {
      rows: [
        ...before.map((directory) => rowOf(directory, isIn(next, directory) ? "stays" : "removed")),
        ...added.map((directory) => rowOf(directory, "added")),
      ],
      relays: [...new Set(added.flatMap(({ relays: named }) => (named ? [...named.inbox, ...named.market] : [])))].filter((relay) => !known.includes(relay)).map(nameOf),
      contacts: directories.selected.peek().length,
    };
  }

  const model: NetworkModel = {
    useNetwork: () => useValue(network),
    async add(kind, typed) {
      const address = readAddress(kind, typed);
      if (!address) return fail("invalid address");
      if (inUse[kind]().includes(address)) return fail("already added");
      const problem = await (kind === "relays" ? addRelay(address) : addToList(kind, address));
      return problem ? fail(problem) : done;
    },
    remove(kind, address) {
      if (kind === "relays") settings.shared.set("relays", state.ownRelays.peek().filter(({ url }) => url !== address));
      else settings.shared.set(SETTING[kind], inUse[kind]().filter((other) => other !== address));
    },
    reset: (kind) => settings.shared.set(kind === "relays" ? "relays" : SETTING[kind], null),

    async planDirectories(plan) {
      const before = state.directories.peek();
      if (plan === "reset") return succeed(changeTo(config.directories));
      if ("remove" in plan) return succeed(changeTo(before.filter((directory) => addressOf(directory) !== plan.remove)));
      const address = readAddress("directories", plan.add);
      if (!address) return fail("invalid address");
      if (before.some((directory) => addressOf(directory) === address)) return fail("already added");
      try {
        const document = await fetchDirectoryDocument({ domain: new URL(address).hostname, baseUrl: address });
        const key = document.oprf.keys[CIRCLE_KEY];
        if (!key) return fail("unsupported");
        if (!document.accepts.some(({ domain, pubkey }) => domain === verifier.domain && pubkey === verifier.pubkey)) return fail("other verifier");
        // Two names of one server would only look like two operators.
        if (before.some(({ domain, oprfKeys }) => domain === document.domain || oprfKeys[CIRCLE_KEY] === key)) return fail("same directory");
        const directory = seen.get(address) ?? configOf(document, key, address);
        seen.set(address, directory);
        return succeed(changeTo([...before, directory]));
      } catch (error) {
        return fail(problemOf(error));
      }
    },
    changeDirectories({ rows }) {
      const known = new Map([...seen, ...state.directories.peek().map((directory) => [addressOf(directory), directory] as const)]);
      const next = rows.flatMap(({ address, change }) => (change === "removed" ? [] : (known.get(address) ?? [])));
      if (next.length < MIN_DIRECTORIES) return;
      // Without a verified number there is nobody to look up, so nothing has to wait.
      const isImmediate = state.attestations.peek().length === 0;
      batch(() => {
        settings.shared.set(isImmediate ? "directories" : "nextDirectories", next);
        if (!isImmediate) directories.startLookup();
      });
      directories.refresh();
    },
  };
  return { model };
}

const nameOf = (address: string) => address.replace(/^\w+:\/\//, "").replace(/\/$/, "");
const problemOf = (error: unknown): AddProblem => (isNetworkProblem(error) ? "unreachable" : "unsupported");

const configOf = ({ domain, pubkey, relays }: DirectoryDocument, circleKey: string, address: string): DirectoryConfig => ({
  domain,
  ...(address !== `https://${domain}` && { baseUrl: address }),
  pubkey,
  oprfKeys: { [CIRCLE_KEY]: circleKey },
  relays: { inbox: readNamed(relays?.discovery), market: readNamed(relays?.offers) } satisfies RelayRoles,
});

const readNamed = (relays: unknown): readonly string[] =>
  Array.isArray(relays) ? [...new Set(relays.flatMap((relay) => parseRelayUrl(relay) ?? []))].slice(0, MAX_NAMED_RELAYS) : [];

/** Adds the scheme when nobody typed one. Null when it cannot be an address. */
function readAddress(kind: ServerKind, typed: string): string | null {
  const text = typed.trim().replace(/\/+$/, "");
  const isSocket = kind === "relays" || kind === "sync";
  const address = text.includes("://") ? text : `${isSocket ? "wss" : "https"}://${text}`;
  // Checks what all servers have in common, such as a real host name.
  const relay = parseRelayUrl(address.replace(/^http/, "ws"));
  if (!relay || isSocket !== /^wss?:/.test(address)) return null;
  return isSocket ? relay : relay.replace(/^ws/, "http").replace(/\/$/, "");
}

function tryToConnect(address: string): Promise<AddProblem | null> {
  return new Promise((resolve) => {
    const socket = new WebSocket(address);
    const end = (problem: AddProblem | null) => {
      clearTimeout(timer);
      socket.close();
      resolve(problem);
    };
    const timer = setTimeout(() => end("unreachable"), CONNECT_TIMEOUT);
    socket.addEventListener("open", () => end(null));
    socket.addEventListener("error", () => end("unreachable"));
  });
}
