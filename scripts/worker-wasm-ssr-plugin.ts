import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
import { posix as posixPath } from "node:path";
import type { Plugin } from "vite";

const require = createRequire(import.meta.url);
const WORKER_MODULE_PREFIX = "workercompiled:";

export function workerWasmSsrPlugin(): Plugin {
  const wasmFiles = new Map<string, string>();

  return {
    name: "worker-wasm-ssr-modules",
    enforce: "pre",
    applyToEnvironment(environment) {
      return environment.name === "ssr";
    },
    resolveId(source) {
      if (!source.endsWith(".wasm?module")) return null;
      const wasmPath = require.resolve(source.slice(0, -"?module".length));
      const fileName = path.basename(wasmPath);
      wasmFiles.set(fileName, wasmPath);
      return {
        id: `${WORKER_MODULE_PREFIX}${fileName.replace(/\.wasm$/, "")}`,
        external: true,
      };
    },
    renderChunk(code, chunk) {
      if (!wasmFiles.size) return null;
      let output = code;
      for (const fileName of wasmFiles.keys()) {
        const importPath = posixPath.relative(
          posixPath.dirname(chunk.fileName),
          `__wasm/${fileName}`,
        );
        const modulePath = `${importPath.startsWith(".") ? importPath : `./${importPath}`}?module`;
        output = output.replaceAll(
          JSON.stringify(`${WORKER_MODULE_PREFIX}${fileName.replace(/\.wasm$/, "")}`),
          JSON.stringify(modulePath),
        );
      }
      return output === code ? null : { code: output, map: null };
    },
    generateBundle() {
      for (const [fileName, wasmPath] of wasmFiles) {
        this.emitFile({
          type: "asset",
          fileName: `__wasm/${fileName}`,
          source: readFileSync(wasmPath),
        });
      }
    },
  };
}
