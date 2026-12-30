import type { NostrVia } from "@/model";

export const viaKeys = {
  signer: "account.me.viaSigner",
  extension: "account.me.viaExtension",
  key: "account.me.viaKey",
} as const satisfies Record<NostrVia, string>;
