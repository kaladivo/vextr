import type Constants from "expo-constants";

/** With the commit, which `app.config.js` adds when it is known. */
export const versionOf = (config: typeof Constants.expoConfig) =>
  [config?.version, config?.extra?.commit && `(${config.extra.commit})`].filter(Boolean).join(" ");
