import {
  createLookups,
  deriveOprfKeys,
  type Service,
  type ServiceContext,
  type ServiceDefinition,
} from "@vextr/server-kit";
import { loadConfig, type DirectoryConfig } from "./config";
import { NewNumbers } from "./newNumbers";

export type { DirectoryConfig } from "./config";

/** Holds one contact circle key and answers blind lookups with it. Never sees a number. */
export const directory: ServiceDefinition<DirectoryConfig> = {
  name: "vextr-directory",
  loadConfig,
  create,
};

function create(config: DirectoryConfig, context: ServiceContext): Service {
  const { db, rateLimits, metrics, clock } = context;
  const newNumbers = new NewNumbers(db, config.newNumbersPerDay, rateLimits, metrics, clock);
  const { routes } = createLookups({
    config,
    context,
    oprfKeys: deriveOprfKeys(config.seed, ["tel/circle/1"]),
    verifiers: config.accepts,
    admit: (holder, verifier) => newNumbers.admit(holder, verifier),
    offers: { attests: false, identifiers: [], sms_countries: [] },
  });
  return {
    route: (path) => routes.get(path),
    cleanUp: () => newNumbers.deleteExpired(),
  };
}
