import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { HandoverRequest } from "./handover/types";

export type SampleInput = Omit<HandoverRequest, "morningDate">;

/** Vouch's sample feed. The page is built once, so this runs at build time. */
export function loadSample(): SampleInput {
  const { hotel, events } = JSON.parse(readFileSync(join(process.cwd(), "data/events.json"), "utf8"));
  return { hotel, events, proseText: readFileSync(join(process.cwd(), "data/night-logs.md"), "utf8") };
}
