import {
  AppName,
  createAppOwner,
  createEvolu,
  createOwnerSecret,
  createQueryBuilder,
  Mnemonic,
  mnemonicToOwnerSecret,
  WebSocketUrlFromString,
} from "@evolu/common";
import { createEvoluBinding } from "@evolu/react";
import { readOwnerMnemonic, writeOwnerMnemonic } from "./ownerMnemonic";
import { run } from "./run";
import { Schema } from "./schema";

const relayUrls = ["wss://evolu.linky.fit", "wss://evolu.eu.freedomrelay.dev"];

const loadOrCreateOwner = () => {
  const stored = readOwnerMnemonic();
  if (stored !== null)
    return createAppOwner(mnemonicToOwnerSecret(Mnemonic.orThrow(stored)));
  const owner = createAppOwner(createOwnerSecret(run.deps));
  writeOwnerMnemonic(owner.mnemonic);
  return owner;
};

export const { evoluError, syncState } = run.deps;

export const evoluPromise = run.ok(
  createEvolu(Schema, {
    appName: AppName.orThrow("vextr"),
    appOwner: loadOrCreateOwner(),
    transports: relayUrls.map((url) => ({
      type: "WebSocket",
      url: WebSocketUrlFromString.orThrow(url),
    })),
  }),
);

export const createQuery = createQueryBuilder(Schema);

export const { EvoluContext, useEvolu, useQuery, useOwnerSyncStatus } =
  createEvoluBinding<typeof Schema>();
