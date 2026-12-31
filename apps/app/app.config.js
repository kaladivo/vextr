const { spawnSync } = require("node:child_process");

const commit = process.env.VERCEL_GIT_COMMIT_SHA || spawnSync("git", ["rev-parse", "HEAD"], { cwd: __dirname, encoding: "utf8" }).stdout;

/** The rest is in `app.json`. The app shows the commit next to its version. */
module.exports = ({ config }) => ({ ...config, extra: { ...config.extra, commit: commit?.slice(0, 7) } });
