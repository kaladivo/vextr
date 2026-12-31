import { unixNow, type FriendMessage, type Hex, type OwnKey } from "@vextr/core";
import type { State } from "./state";
import { rowId } from "./storage/tables";

/**
 * What a message to one of my discovery keys can lead to. `expected`: a friend wrote it, or somebody with a code I show
 * now. `possible`: it can match a contact I add later. `nothing`: anybody can make those for free, in any number.
 */
export function prospectOf({ tables, tokens, attestationsIn }: State, own: OwnKey, peer: Hex, message: FriendMessage): "expected" | "possible" | "nothing" {
  if (tables.friend.get(rowId(peer))) return "expected";
  // It proves nothing about its sender. The hello that comes with it does.
  if (message.type === "circle") return tables._hello.get(rowId(own, peer, "hello")) ? "possible" : "nothing";
  const token = tokens.value.find((known) => known.token === message.token && known.usedBy === null);
  if (token && token.expiresAt > unixNow()) return "expected";
  return token || attestationsIn(message).some(({ pubkey }) => pubkey === peer) ? "possible" : "nothing";
}
