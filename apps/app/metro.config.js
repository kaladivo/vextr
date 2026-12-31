const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push("wasm");

const sqliteWasm = path.join(
  __dirname,
  "../../node_modules/@evolu/sqlite-wasm/dist/wasm/sqlite3.wasm",
);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // @evolu/web names its workers `new URL("Db.worker.js", import.meta.url)`. Ours stay awake and load those of Evolu.
  if (moduleName === "Db.worker.js" || moduleName === "Shared.worker.js")
    return {
      type: "sourceFile",
      filePath: path.join(__dirname, "src/evolu/workers", moduleName.replace(".js", ".ts")),
    };
  // Metro does not emit files located by import.meta.url, so the wasm URL comes from an asset import instead.
  if (
    moduleName === "./WasmUrl.js" &&
    context.originModulePath.includes("/@evolu/sqlite-wasm/")
  )
    return {
      type: "sourceFile",
      filePath: path.join(__dirname, "src/evolu/sqliteWasmUrl.ts"),
    };
  if (moduleName === "evolu-sqlite3.wasm")
    return { type: "assetFiles", filePaths: [sqliteWasm] };
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
