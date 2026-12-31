import type { AddProblem, DirectoryChange, Network, NetworkModel, ServerKind, ServerRow } from "../network";
import { done, fail, succeed } from "../outcome";
import { recommended, server } from "./data/network";
import { startLooking } from "./phone";
import { getState, update, useDemo, wait } from "./store";

const sameOperator = (rows: readonly ServerRow[]) => rows.every(({ recommended: isOurs }) => isOurs);

function setServers(kind: ServerKind, rows: readonly ServerRow[]) {
  update(({ network: current }) => {
    const servers: Network["servers"] = { ...current.servers, [kind]: rows };
    return { network: { ...current, servers, hasOneOperator: sameOperator(servers.directories) } };
  });
}

const serversOf = (kind: ServerKind) => getState().network.servers[kind];

/** Adds `wss://` or `https://` when nothing was typed. */
function fullAddress(kind: ServerKind, typed: string): string {
  const address = typed.trim().toLowerCase().replace(/\/+$/, "");
  const scheme = kind === "relays" || kind === "sync" ? "wss://" : "https://";
  return address.includes("://") ? address : `${scheme}${address}`;
}

async function check(kind: ServerKind, address: string): Promise<AddProblem | null> {
  if (!/^(wss|https):\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/\S*)?$/.test(address)) return "invalid address";
  if (serversOf(kind).some((row) => row.address === address)) return "already added";
  await wait(800);
  if (getState().status.offline || address.includes("unreachable")) return "unreachable";
  return address.includes("unsupported") ? "unsupported" : null;
}

const withTwoFixed = (rows: readonly ServerRow[]) => rows.map((row) => ({ ...row, canRemove: rows.length > 2 }));

export const network: NetworkModel = {
  useNetwork: () => useDemo(({ network: current }) => current),
  async add(kind, typed) {
    const address = fullAddress(kind, typed);
    const problem = await check(kind, address);
    if (problem) return fail(problem);
    setServers(kind, [...serversOf(kind), server(address, { recommended: false })]);
    return done;
  },
  remove: (kind, address) => setServers(kind, serversOf(kind).filter((row) => row.address !== address)),
  reset: (kind) => setServers(kind, recommended(kind)),

  async planDirectories(plan) {
    const before = serversOf("directories");
    const row = ({ address, name }: ServerRow, change: DirectoryChange["rows"][number]["change"]) => ({ address, name, change });
    const contacts = getState().people.filter(({ number, leftOut }) => number !== null && !leftOut).length;
    if (plan === "reset") {
      const after = recommended("directories");
      const isIn = (rows: readonly ServerRow[], { address }: ServerRow) => rows.some((other) => other.address === address);
      const kept = before.map((item) => row(item, isIn(after, item) ? "stays" : "removed"));
      const added = after.filter((item) => !isIn(before, item)).map((item) => row(item, "added"));
      return succeed({ rows: [...kept, ...added], relays: [], contacts });
    }
    if ("remove" in plan) {
      const rows = before.map((item) => row(item, item.address === plan.remove ? "removed" : "stays"));
      return succeed({ rows, relays: [], contacts });
    }
    const address = fullAddress("directories", plan.add);
    const problem = await check("directories", address);
    if (problem) return fail(problem);
    return succeed({ rows: [...before.map((item) => row(item, "stays")), row(server(address), "added")], relays: ["relay.example.org"], contacts });
  },
  changeDirectories({ rows }) {
    const ours = new Set(recommended("directories").map(({ address }) => address));
    const stay = rows.filter(({ change }) => change !== "removed").map(({ address }) => server(address, { recommended: ours.has(address) }));
    setServers("directories", withTwoFixed(stay));
    startLooking();
  },
};
