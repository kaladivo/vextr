import {
  createLookups,
  deriveOprfKeys,
  type Service,
  type ServiceContext,
  type ServiceDefinition,
} from "@vextr/server-kit";
import { loadConfig, type DirectoryConfig } from "./config";
import { limitNewNumbers } from "./newNumbers";

export type { DirectoryConfig } from "./config";

/** Holds one contact circle key and answers blind lookups with it. Never sees a number. */
export const directory: ServiceDefinition<DirectoryConfig> = {
  name: "vextr-directory",
  loadConfig,
  create,
};

function create(config: DirectoryConfig, context: ServiceContext): Service {
  const { routes } = createLookups({
    config,
    context,
    oprfKeys: deriveOprfKeys(config.seed, ["tel/circle/1"]),
    verifiers: config.accepts,
    admitNew: limitNewNumbers(config.newNumbersPerDay, context.rateLimits, context.metrics),
    offers: { attests: false, identifiers: [], sms_countries: [], relays: config.relays },
  });
  return { route: (path) => routes.get(path) };
}
