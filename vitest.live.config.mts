import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Calls the real model and costs money. Run with: npm run check:live
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: { environment: "node", include: ["tests/live/*.live.ts"], testTimeout: 120_000, maxConcurrency: 2, fileParallelism: false },
});
