import type { ServiceDefinition } from "@vextr/server-kit";
import { loadConfig, type PushConfig } from "./config";
import { postLetter, type PostLetter } from "./postLetter";
import { Push } from "./push";

export type { PushConfig } from "./config";

/** A test passes its own way to post, because the real one refuses every address on this machine. */
export const createPush = (post: PostLetter): ServiceDefinition<PushConfig> => ({
  name: "vextr-push",
  loadConfig,
  create: (config, context) => new Push(config, context, post),
});

/** Wakes a phone or a browser when a relay gets something for one of its keys. */
export const push = createPush(postLetter);
