import { expect, it } from "vitest";
import { buildHandover } from "@/lib/handover/build";
import { parseRequest } from "@/lib/handover/input";
import { createProseReader } from "@/lib/handover/prose-reader";
import { actualRows, differences, expectedRows, readProjectFile } from "../fixtures/expected";

const data = JSON.parse(readProjectFile("data/events.json"));
const proseText = readProjectFile("data/night-logs.md");
const RUNS = [1, 2, 3];
const DAYS = ["29", "30"];

it.concurrent.each(RUNS.flatMap((run) => DAYS.map((day) => ({ run, day }))))("run $run, $day May", async ({ run, day }) => {
  // No cache: every run asks the real model.
  const read = createProseReader({ apiKey: process.env.GEMINI_API_KEY, useCache: false });
  const reading = await read(proseText);
  const request = parseRequest({ hotel: data.hotel, events: data.events, proseText, morningDate: `2026-05-${day}` });
  const handover = buildHandover(request, reading.nights);
  const found = differences(expectedRows(day), actualRows(handover));
  const report = [
    `=== run ${run}, ${day} May: ${handover.items.length} items, ${reading.modelMs} ms, ${reading.attempts} attempt(s)${reading.retryReason ? ` (${reading.retryReason})` : ""}, second read ${reading.secondRead}, ${found.length} difference(s)`,
    ...found.map((line) => `  ${line}`),
    ...handover.warnings.map((line) => `  warning: ${line}`),
  ];
  if (process.env.SHOW_ENTRIES) report.push(JSON.stringify(reading.nights, null, 1), ...handover.items.map(({ text, flags }) => `  * ${text}\n    ${flags.join(" | ")}`));
  process.stdout.write(`${report.join("\n")}\n`);
  expect(found).toEqual([]);
});
