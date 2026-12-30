import {
  ConfigError,
  DAY,
  integer,
  readServerConfig,
  type Environment,
  type ServerConfig,
} from "@vextr/server-kit";

export interface MediaConfig extends ServerConfig {
  maxBlobBytes: number;
  maxTotalBytes: number;
  minFreeBytes: number;
  lifetime: number;
  uploadsPerHour: number;
  bytesPerDay: number;
}

export function loadConfig(env: Environment): MediaConfig {
  const config = {
    ...readServerConfig(env),
    maxBlobBytes: integer(env, "MEDIA_MAX_BLOB_BYTES", 5_000_000),
    maxTotalBytes: integer(env, "MEDIA_MAX_TOTAL_BYTES", 4_000_000_000),
    minFreeBytes: integer(env, "MEDIA_MIN_FREE_BYTES", 200_000_000, 0),
    lifetime: integer(env, "MEDIA_LIFETIME_DAYS", 90) * DAY,
    uploadsPerHour: integer(env, "UPLOADS_PER_HOUR", 60),
    bytesPerDay: integer(env, "UPLOAD_BYTES_PER_DAY", 200_000_000),
  };
  if (config.maxBlobBytes > config.maxTotalBytes)
    throw new ConfigError("MEDIA_MAX_BLOB_BYTES must not exceed MEDIA_MAX_TOTAL_BYTES");
  return config;
}
