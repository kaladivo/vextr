import type { Outcome, Reason } from "./outcome";

export const SERVER_KINDS = ["directories", "relays", "sync", "photos", "prices"] as const;
export type ServerKind = (typeof SERVER_KINDS)[number];

export type ServerRow = {
  /** With `wss://` or `https://`. Also the key of the row. */
  readonly address: string;
  /** Without them. */
  readonly name: string;
  readonly status: "connected" | "connecting" | "unreachable" | "error";
  readonly recommended: boolean;
  /** The last directory has to stay. */
  readonly canRemove: boolean;
};

export type Network = {
  readonly servers: Record<ServerKind, readonly ServerRow[]>;
  /** One operator runs all my directories and could compute the circles and read what goes through them. */
  readonly hasOneOperator: boolean;
};

export type AddProblem =
  | "invalid address"
  | "already added"
  | "unreachable"
  /** It answers, but not as a server of this kind. */
  | "unsupported";

/** The new list of directories. Nothing happens before `changeDirectories`. */
export type DirectoryChange = {
  readonly rows: readonly {
    readonly address: string;
    readonly name: string;
    readonly change: "stays" | "added" | "removed";
  }[];
  /** People to look up again. */
  readonly contacts: number;
  /** The new directories do not accept the verification I have, so another code by SMS is needed. */
  readonly needsNewCode: boolean;
};

export type NetworkModel = {
  useNetwork(): Network;
  /** Checks the server first. For all kinds except directories. */
  add(kind: Exclude<ServerKind, "directories">, address: string): Promise<Outcome<Reason<AddProblem>>>;
  remove(kind: Exclude<ServerKind, "directories">, address: string): void;
  reset(kind: Exclude<ServerKind, "directories">): void;

  /** Directories change in two steps, because everyone has to be looked up again. */
  planDirectories(
    plan: { readonly add: string } | { readonly remove: string } | "reset",
  ): Promise<Outcome<Reason<AddProblem>, DirectoryChange>>;
  /** Starts the lookup. The old directories stay in use until all new ones have answered. */
  changeDirectories(change: DirectoryChange): void;
};
