import { ConfigError, loadConfig, type Config } from "./config";
import { startServer } from "./server";

function configOrExit(): Config {
  try {
    return loadConfig(process.env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    console.error(`Configuration error: ${error.message}`);
    process.exit(1);
  }
}

const config = configOrExit();
const server = startServer(config);
console.log(`vextr-node listens on ${config.hostname}:${server.port}`);

for (const signal of ["SIGTERM", "SIGINT"] as const)
  process.once(signal, () => void server.stop().then(() => process.exit(0)));
