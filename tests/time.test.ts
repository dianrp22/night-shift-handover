import { describe, expect, it } from "vitest";
import { isValidDate, isValidTimestamp, morningOf, shiftEnd } from "@/lib/handover/time";

describe("shift times", () => {
  it("ends the shift at 07:00 in the hotel's timezone", () => {
    expect(new Date(shiftEnd("2026-03-10", "+08:00")).toISOString()).toBe("2026-03-09T23:00:00.000Z");
    expect(new Date(shiftEnd("2026-03-10", "-05:30")).toISOString()).toBe("2026-03-10T12:30:00.000Z");
  });

  it.each([
    ["2026-03-09T23:30:00+08:00", "2026-03-10"],
    ["2026-03-10T07:00:00+08:00", "2026-03-10"],
    ["2026-03-10T07:00:01+08:00", "2026-03-11"],
    ["2026-03-09T23:00:00Z", "2026-03-10"],
  ])("puts %s in the handover for %s", (timestamp, morning) => {
    expect(morningOf(Date.parse(timestamp), "+08:00")).toBe(morning);
  });

  it("rejects impossible dates and times without an offset", () => {
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("2028-02-29")).toBe(true);
    expect(isValidTimestamp("2026-02-30T01:00:00+08:00")).toBe(false);
    expect(isValidTimestamp("2026-02-20T25:00:00+08:00")).toBe(false);
    expect(isValidTimestamp("2026-02-20T01:00:00")).toBe(false);
    expect(isValidTimestamp("2026-02-20T01:00:00+08:00")).toBe(true);
  });
});
