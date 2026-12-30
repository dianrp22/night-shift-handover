import { expect, it } from "vitest";
import { createProseReader } from "@/lib/handover/prose-reader";
import { readProjectFile } from "../fixtures/expected";
import { SAMPLE_NIGHTS, SAMPLE_PROSE } from "../fixtures/sample-prose";

const REMOVED = [SAMPLE_PROSE["P-205"], SAMPLE_PROSE["P-coffee"]];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The first answer is ours and leaves out two issues. The second answer comes from the real model. */
it.concurrent.each([1, 2, 3])("finds two issues that the first read left out (run %i)", async (run) => {
  const nights = SAMPLE_NIGHTS.map((night) => ({
    ...night,
    weekday: night.weekday === null ? null : WEEKDAYS[night.weekday],
    entries: night.entries.filter((entry) => !REMOVED.includes(entry)),
  }));
  let isFirst = true;
  const send: typeof fetch = async (url, init) => {
    if (!isFirst) return fetch(url, init);
    isFirst = false;
    return Response.json({ status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text: JSON.stringify({ nights }) }] }] });
  };
  const read = createProseReader({ apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || undefined, fetch: send, useCache: false });
  const result = await read(readProjectFile("data/night-logs.md"));
  const added = result.nights.flatMap(({ entries }) => entries).slice(-2).map(({ topic, rooms }) => [topic, ...rooms].join(" "));
  const known = nights.flatMap(({ entries }) => entries.map(({ excerpt }) => excerpt));
  const extra = result.nights.flatMap(({ entries }) => entries).filter(({ excerpt }) => !known.includes(excerpt));
  process.stdout.write(`=== second read ${run}: ${result.secondRead}\n${extra.map((entry) => `  ${entry.topic} [${entry.rooms}] ${entry.status}: ${entry.excerpt}`).join("\n")}\n`);
  expect(result.secondRead).toBe("added_2");
  expect(added.sort()).toEqual(["occupancy 205", "staff_equipment"]);
});
