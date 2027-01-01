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
  /** Sends on to Google and Apple. */
  expo: {
    server: string;
    /** Only when the project at Expo asks for one. */
    accessToken: string | undefined;
    /** Whether an iPhone shows a fixed text for requests and chats, without the app. */
    showsText: boolean;
  };
}

export function loadConfig(env: Environment): PushConfig {
  const relay = required(env, "RELAY");
  if (URL.parse(relay)?.protocol !== "wss:") throw new ConfigError("RELAY must be a wss:// address");
  if (!["", "on", "off"].includes(env.IPHONE_TEXT ?? "")) throw new ConfigError("IPHONE_TEXT must be on or off");
  const expo = {
    server: "https://exp.host/--/api/v2/push/send",
    accessToken: env.EXPO_ACCESS_TOKEN || undefined,
    showsText: env.IPHONE_TEXT === "on",
  };
  return { ...readServerConfig(env), relay, pause: 20, places: 200_000, expo };
}
