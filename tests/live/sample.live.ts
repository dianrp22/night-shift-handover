import { afterAll, describe, expect, it } from "vitest";
import { buildHandover } from "@/lib/handover/build";
import { parseRequest } from "@/lib/handover/input";
import { createProseReader, DEFAULT_MODEL, parseNights, ProseReadError, type RawNight } from "@/lib/handover/prose-reader";
import { actualRows, differences, expectedRows, proseLabel, readProjectFile } from "../fixtures/expected";
import { SAMPLE_PROSE } from "../fixtures/sample-prose";

// LIVE_MORNINGS sets the rounds, such as "28,26;28,27". Each round runs its mornings at the same time.
const rounds = (process.env.LIVE_MORNINGS ?? "29,30;29,30;29,30").split(";").map((days, index) => ({ round: index + 1, days: days.split(",") }));
// GEMINI_MODEL chooses the model. LIVE_PAUSE_MS waits between rounds to avoid the rate limit.
const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
const pauseMs = Number(process.env.LIVE_PAUSE_MS ?? 0);

const data = JSON.parse(readProjectFile("data/events.json"));
const proseText = readProjectFile("data/night-logs.md");

const total = { model, matched: 0, wrong: 0, noAnswer: 0, missingAfterFirstRead: 0, recoveredBySecondRead: 0, modelMs: [] as number[], errors: {} as Record<string, number> };
const count = (error: string) => (total.errors[error] = (total.errors[error] ?? 0) + 1);

/** Issues with no matching excerpt: skipped by the model, or not copied word for word. */
const missing = (nights: RawNight[]) => {
  const found = nights.flatMap(({ entries }) => entries.map(({ excerpt }) => proseLabel(excerpt)));
  return Object.keys(SAMPLE_PROSE).filter((label) => !found.includes(label));
};

/** Uses the real network, and notes every error and the first usable answer. */
function watchCalls() {
  const seen: { first: RawNight[] | null } = { first: null };
  const send: typeof fetch = async (url, init) => {
    try {
      const response = await fetch(url, init);
      if (!response.ok) count(String(response.status));
      else if (!seen.first) {
        const body = await response.clone().json();
        const parts = (body.steps ?? []).filter((step: { type: string }) => step.type === "model_output").flatMap((step: { content: { text?: string }[] }) => step.content);
        seen.first = parseNights(parts.map((part: { text?: string }) => part.text ?? "").join(""));
      }
      return response;
    } catch (error) {
      count(error instanceof Error && error.name === "TimeoutError" ? "timeout" : "network");
      throw error;
    }
  };
  return { seen, send };
}

describe.each(rounds)("round $round", ({ round, days }) => {
  it("waits for the rate limit", { timeout: pauseMs + 1_000 }, async () => {
    if (round > 1) await new Promise((resolve) => setTimeout(resolve, pauseMs));
  });

  it.concurrent.each(days)("%s May", async (day) => {
    const { seen, send } = watchCalls();
    // No cache: every run asks the real model.
    const read = createProseReader({ apiKey: process.env.GEMINI_API_KEY, model, fetch: send, useCache: false });
    const reading = await read(proseText).catch((error: unknown) => {
      total.noAnswer++;
      process.stdout.write(`=== ${model} run ${round}, ${day} May: NO ANSWER (${error instanceof ProseReadError ? error.reason : error})\n`);
      throw error;
    });
    const request = parseRequest({ hotel: data.hotel, events: data.events, proseText, morningDate: `2026-05-${day}` });
    const handover = buildHandover(request, reading.nights);
    const found = differences(expectedRows(day), actualRows(handover));

    const skipped = missing(seen.first ?? []);
    const recovered = skipped.filter((label) => !missing(reading.nights).includes(label));
    total.missingAfterFirstRead += skipped.length;
    total.recoveredBySecondRead += recovered.length;
    total.modelMs.push(reading.modelMs);
    if (found.length === 0) total.matched++;
    else total.wrong++;

    const report = [
      `=== ${model} run ${round}, ${day} May: ${handover.items.length} items, ${reading.modelMs} ms, ${reading.attempts} attempt(s)${reading.retryReason ? ` (${reading.retryReason})` : ""}, missing after first read [${skipped}], second read ${reading.secondRead} recovered [${recovered}], ${found.length} difference(s)`,
      ...found.map((line) => `  ${line}`),
      ...handover.warnings.map((line) => `  warning: ${line}`),
    ];
    if (process.env.SHOW_ENTRIES) report.push(JSON.stringify(reading.nights, null, 1), ...handover.items.map(({ text, flags }) => `  * ${text}\n    ${flags.join(" | ")}`));
    process.stdout.write(`${report.join("\n")}\n`);
    expect(found).toEqual([]);
  });
});

afterAll(() => {
  const { modelMs, ...rest } = total;
  const averageMs = modelMs.length ? Math.round(modelMs.reduce((sum, ms) => sum + ms, 0) / modelMs.length) : null;
  process.stdout.write(`TOTAL ${JSON.stringify({ ...rest, averageMs })}\n`);
});
