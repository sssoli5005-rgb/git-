import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";

const require = createRequire(import.meta.url);
const TEST_MODULE_PREFIX = "\0worker-wasm-test:";

export function testWorkerWasmPlugin(): Plugin {
  return {
    name: "test-worker-wasm-modules",
    enforce: "pre",
    resolveId(source) {
      if (!source.endsWith(".wasm?module")) return null;
      const wasmPath = require.resolve(source.slice(0, -"?module".length));
      return `${TEST_MODULE_PREFIX}${wasmPath}`;
    },
    load(id) {
      if (!id.startsWith(TEST_MODULE_PREFIX)) return null;
      const wasmPath = id.slice(TEST_MODULE_PREFIX.length);
      const wasmBase64 = readFileSync(wasmPath).toString("base64");
      return `export default new WebAssembly.Module(Uint8Array.from(atob(${JSON.stringify(wasmBase64)}), (value) => value.charCodeAt(0)));`;
    },
  };
}
