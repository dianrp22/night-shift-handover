import { mergeConfig } from "vitest/config";
import base from "./vitest.config.mts";

// Calls the real model and costs money. Run with: npm run check:live
export default { ...mergeConfig(base, {}), test: { environment: "node", include: ["tests/live/*.live.ts"], testTimeout: 60_000 } };
