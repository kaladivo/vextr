import { ConfigError, type ServerConfig } from "./config";
import { startService, type ServiceDefinition } from "./server";

/** The main program of a service: settings from the environment, a clean stop on a signal. */
export function runService<C extends ServerConfig>(service: ServiceDefinition<C>): void {
  const { config, server } = startOrExit(service);
  console.log(`${service.name} listens on ${config.hostname}:${server.port}`);

  for (const signal of ["SIGTERM", "SIGINT"] as const)
    process.once(signal, () => void server.stop().then(() => process.exit(0)));
}

function startOrExit<C extends ServerConfig>(service: ServiceDefinition<C>) {
  try {
    const config = service.loadConfig(process.env);
    return { config, server: startService(service, config) };
  } catch (error) {
    const problem = settingToChange(error);
    if (!problem) throw error;
    console.error(`Configuration error: ${problem}`);
    process.exit(1);
  }
}

function settingToChange(error: unknown): string | undefined {
  if (error instanceof ConfigError) return error.message;
  if (error instanceof Error && "code" in error && error.code === "EADDRINUSE")
    return "PORT is already in use";
  return undefined;
}
