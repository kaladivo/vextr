import type { ServiceDefinition } from "@vextr/server-kit";
import { loadConfig, type MediaConfig } from "./config";
import { Media } from "./media";

export type { MediaConfig } from "./config";

/** A Blossom server for encrypted photos. */
export const media: ServiceDefinition<MediaConfig> = {
  name: "vextr-media",
  loadConfig,
  create: (config, context) => new Media(config, context),
};
