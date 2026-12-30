// Stands in for @evolu/sqlite-wasm's WasmUrl.js on the web, see metro.config.js.
import wasmPath from "evolu-sqlite3.wasm";

export const sqliteWasmUrl = new URL(wasmPath, location.href);
