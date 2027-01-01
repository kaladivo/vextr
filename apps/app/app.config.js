const { spawnSync } = require("node:child_process");

const { EAS_PROJECT_ID, GOOGLE_SERVICES_FILE } = process.env;
const commit = process.env.VERCEL_GIT_COMMIT_SHA || spawnSync("git", ["rev-parse", "HEAD"], { cwd: __dirname, encoding: "utf8" }).stdout;

/** Lets Google and Apple wake the app. */
const withExpoPush = (config) => ({
  ...config,
  extra: { ...config.extra, eas: { projectId: EAS_PROJECT_ID } },
  android: { ...config.android, googleServicesFile: GOOGLE_SERVICES_FILE },
  plugins: config.plugins.map((plugin) => {
    const [name, options] = [plugin].flat();
    return name === "expo-notifications" ? [name, { ...options, enableBackgroundRemoteNotifications: true }] : plugin;
  }),
});

/** The rest is in `app.json`. The app shows the commit next to its version. */
module.exports = ({ config }) => {
  const complete = { ...config, extra: { ...config.extra, commit: commit?.slice(0, 7) } };
  return EAS_PROJECT_ID ? withExpoPush(complete) : complete;
};
