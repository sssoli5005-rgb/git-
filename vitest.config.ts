import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { testWorkerWasmPlugin } from "./scripts/test-worker-wasm-plugin";
import path from "node:path";

export default defineConfig({
  plugins: [react(), testWorkerWasmPlugin()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    server: {
      deps: {
        inline: ["@jsquash/jpeg", "@jsquash/png", "@jsquash/resize", "@jsquash/webp"],
      },
    },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
