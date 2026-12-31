import {
  ConfigError,
  readServerConfig,
  required,
  type Environment,
  type ServerConfig,
} from "@vextr/server-kit";

export interface PushConfig extends ServerConfig {
  /** Must carry the inboxes and chats of the app, and show new gift wraps to anybody. */
  relay: string;
  /** Seconds between two pushes to one address. */
  pause: number;
  /** Registrations for everybody together. */
  places: number;
}

export function loadConfig(env: Environment): PushConfig {
  const relay = required(env, "RELAY");
  if (URL.parse(relay)?.protocol !== "wss:") throw new ConfigError("RELAY must be a wss:// address");
  return { ...readServerConfig(env), relay, pause: 20, places: 200_000 };
}
