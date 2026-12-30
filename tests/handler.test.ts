import { describe, expect, it, vi } from "vitest";
import { createHandler } from "@/lib/handover/handler";
import { LIMITS } from "@/lib/handover/input";
import type { LogFields } from "@/lib/handover/log";
import { ProseReadError, type ProseReader } from "@/lib/handover/prose-reader";
import { event, nightsOf, prose, request, type NightEntry } from "./fixtures/make";

const post = (body: unknown) =>
  new Request("http://test/handover", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });
const reader = (entries: NightEntry[]): ProseReader => async () => ({ nights: nightsOf(entries), modelMs: 12, attempts: 1, retryReason: null, secondRead: "not_needed", cached: false });

function setup(read: ProseReader) {
  const lines: LogFields[] = [];
  const POST = createHandler(read, (level, name, fields) => lines.push({ level, name, ...fields }));
  return { POST, lines };
}

describe("POST /handover", () => {
  it("returns 400 for bad JSON and bad fields", async () => {
    const { POST, lines } = setup(reader([]));
    expect((await POST(post("{ nope"))).status).toBe(400);
    const response = await POST(post(request("2027-02-30", [])));
    expect(response.status).toBe(400);
    expect((await response.json()).problems.join(" ")).toMatch(/morningDate/);
    expect(lines.map(({ reason }) => reason)).toEqual(["invalid_json", "invalid_input"]);
  });

  it("returns 413 for input that is too large, without calling the model", async () => {
    const read = vi.fn(reader([]));
    const { POST, lines } = setup(read);
    const base = request("2027-01-12", []);
    const one = event("2027-01-12T01:00", "x");
    const large = [
      { ...base, proseText: "x".repeat(LIMITS.proseChars + 1) },
      { ...base, events: Array(LIMITS.events + 1).fill(one) },
      { ...base, extra: "x".repeat(LIMITS.bodyBytes) },
    ];
    for (const body of large) {
      const response = await POST(post(body));
      expect(response.status).toBe(413);
      expect((await response.json()).error).toMatch(/limit is/);
    }
    expect(read).not.toHaveBeenCalled();
    expect(lines.map(({ reason }) => reason)).toEqual(Array(3).fill("input_too_large"));
    expect((await POST(post({ ...base, proseText: "x".repeat(LIMITS.proseChars) }))).status).toBe(200);
  });

  it("returns a handover, and reads prose only when there is some", async () => {
    const entry = prose("2027-01-12", "Aircon in 5 is broken.", { topic: "aircon", rooms: ["5"] });
    const read = vi.fn(reader([entry]));
    const { POST } = setup(read);
    const empty = await POST(post(request("2027-01-12", [])));
    expect((await empty.json()).warnings).toEqual(["No input received; verify the feed."]);
    expect(read).not.toHaveBeenCalled();
    const full = await (await POST(post(request("2027-01-12", [event("2027-01-12T01:00", "Aircon broken.", { room: "5" })], [entry])))).json();
    expect(full.items).toHaveLength(1);
    expect(full.items[0].refs).toHaveLength(2);
  });

  it.each([
    [new ProseReadError("model_timeout", 40_000, 2), 503, "model_timeout"],
    [new Error("bug near Ana Ruiz"), 500, "internal_error"],
  ])("returns an error without items when reading fails (%s)", async (error, status, reason) => {
    const { POST, lines } = setup(async () => { throw error; });
    const response = await POST(post(request("2027-01-12", [], [prose("2027-01-12", "x")])));
    expect(response.status).toBe(status);
    expect(await response.json()).not.toHaveProperty("items");
    expect(lines).toEqual([expect.objectContaining({ level: "error", reason, hotelId: "pine-lodge", morningDate: "2027-01-12" })]);
    expect(JSON.stringify(lines)).not.toContain("Ruiz");
  });

  it("logs IDs, counts, and codes, but no guest text", async () => {
    const entries = [prose("2027-01-12", "Ana Ruiz in 5 has no wifi.", { topic: "wifi", rooms: ["5"], guest: "Ana Ruiz" })];
    const { POST, lines } = setup(reader(entries));
    const input = request("2027-01-12", [event("2027-01-12T01:00", "Bo Lind paid no deposit.", { type: "deposit_issue", room: "6", guest: "Bo Lind" })], entries);
    const response = await POST(post({ ...input, proseText: `${input.proseText}\n\nPlease call Cy Moss about the piano.` }));
    expect(response.headers.get("x-request-id")).toBe(lines[0].requestId);
    expect(lines).toEqual([expect.objectContaining({
      level: "info", name: "handover_created", status: 200, hotelId: "pine-lodge", morningDate: "2027-01-12",
      eventCount: 1, proseEntryCount: 1, modelMs: 12, modelAttempts: 1, modelCached: false, warnings: ["log_not_covered"],
    })]);
    expect(JSON.stringify(lines)).not.toMatch(/Ruiz|Lind|Moss|piano|wifi\./);
  });
});
