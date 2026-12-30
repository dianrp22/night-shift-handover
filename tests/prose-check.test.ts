import { describe, expect, it } from "vitest";
import { addMissedEntries, checkEntry, checkProse, numbersIn } from "@/lib/handover/prose-check";
import type { RawEntry, RawNight } from "@/lib/handover/prose-reader";

const raw = (extra: Partial<RawEntry>): RawEntry => ({
  excerpt: "", summary: "Summary.", topic: "other", rooms: [], location: null, guest: null,
  time: null, status: "unresolved", tomorrowPhrase: null, ...extra,
});
const night = (heading: string | null, extra: Partial<RawNight> = {}): RawNight => ({
  heading, morningDay: 14, morningMonth: 1, morningYear: null, weekday: null, entries: [], ...extra,
});
const morning = "2027-01-15";

describe("checking one entry", () => {
  const excerpt = "Kamar 12: AC rusak sejak 2am, deposit 50 belum dibayar.";

  it("keeps a supported summary", () => {
    const entry = checkEntry(raw({ summary: "Aircon in room 12 broken since 02:00. Deposit of 50 not paid.", rooms: ["12"], time: "02:00" }), excerpt, morning);
    expect(entry).toMatchObject({ rooms: ["12"], time: "02:00", flags: [] });
    expect(entry.summary).toMatch(/^Aircon/);
  });

  it.each([
    ["a room", "Aircon in room 13 is broken."],
    ["an amount", "Deposit of 500 not paid."],
    ["a time", "Broken since 3am."],
    ["a number word", "Broken for four days."],
    ["another language", "空调坏了。"],
  ])("shows the original text when the summary has %s that does not fit", (_name, summary) => {
    const entry = checkEntry(raw({ summary }), excerpt, morning);
    expect(entry.summary).toBe(excerpt);
    expect(entry.flags.join(" ")).toMatch(/original text is shown/);
  });

  it("removes fields that are not in the text", () => {
    const entry = checkEntry(raw({ rooms: ["12", "99"], location: "4th floor corridor", guest: "Bo", time: "05:00", tomorrowPhrase: "besok" }), excerpt, morning);
    expect(entry).toMatchObject({ rooms: ["12"], location: null, guest: null, time: null, tomorrowPhrase: null });
    expect(entry.flags).toHaveLength(2);
  });

  it("compares numbers in different forms", () => {
    expect(numbersIn("around 1am, SGD 1,000, 3:05 PM")).toEqual(new Set(["01:00", "15:05", "1000"]));
    expect(numbersIn("两晚")).toEqual(numbersIn("two nights"));
    expect(numbersIn("no one came")).toEqual(new Set());
  });
});

describe("checking the whole log", () => {
  const log = "Night of 13 Jan\n\nHi!\n\n- Lift  stuck\non floor 3. 208 房漏水。Pool gate is broken.\n";

  it("accepts only exact excerpts, and lists text that no excerpt covers", () => {
    const entries = [raw({ excerpt: "Lift stuck on floor 3." }), raw({ excerpt: "Room 208 is leaking." })];
    const result = checkProse([night("Night of 13 Jan", { entries })], log, morning);
    expect(result.entries.map(({ excerpt, morningDate }) => [excerpt, morningDate])).toEqual([["Lift  stuck\non floor 3.", "2027-01-14"]]);
    expect(result.warnings.map(({ code }) => code)).toEqual(["excerpt_not_in_log", "log_not_covered"]);
    expect(result.warnings[1].message).toMatch(/“208 房漏水。” “Pool gate is broken.”$/);
  });

  it("has no warning when everything is covered", () => {
    const entries = [raw({ excerpt: "Lift stuck on floor 3. 208 房漏水。Pool gate is broken." })];
    expect(checkProse([night("Night of 13 Jan", { entries })], log, morning).warnings).toEqual([]);
  });

  it("picks the closest year, and warns about a wrong weekday or a missing date", () => {
    const entries = [raw({ excerpt: "Pool gate is broken." })];
    const check = (extra: Partial<RawNight>, selected = morning, heading: string | null = "Night of 13 Jan") => {
      const result = checkProse([night(heading, { entries, ...extra })], log, selected);
      return [result.entries[0].morningDate, result.warnings.some(({ code }) => code === "log_date_unclear")];
    };
    expect(check({ weekday: 4 })).toEqual(["2027-01-14", false]);
    expect(check({}, "2026-12-30")).toEqual(["2027-01-14", false]);
    expect(check({ weekday: 1 })).toEqual(["2027-01-14", true]);
    expect(check({ morningDay: 20 })).toEqual([morning, true]);
    expect(check({ morningDay: null })).toEqual([morning, true]);
    expect(check({}, morning, null)).toEqual([morning, true]);
  });
});

describe("adding entries from a second read", () => {
  const log = "- 5 has no wifi. Please help. 6 has no wifi. Lamp broken.\n- Bye";
  const first = [night(null, { entries: [raw({ excerpt: "5 has no wifi.", topic: "wifi", rooms: ["5"] })] })];
  const add = (...entries: RawEntry[]) => addMissedEntries(first, entries, log)[0].entries.map(({ excerpt }) => excerpt).slice(1);

  it("ignores a comment on an issue in the same line", () => {
    expect(add(raw({ excerpt: "Please help.", topic: "wifi", rooms: ["5"] }))).toEqual([]);
  });

  it("keeps another room, another topic, and entries when the first read found nothing", () => {
    expect(add(raw({ excerpt: "6 has no wifi.", topic: "wifi", rooms: ["6"] }), raw({ excerpt: "Lamp broken." }))).toEqual(["6 has no wifi.", "Lamp broken."]);
    expect(addMissedEntries([], [raw({ excerpt: "Lamp broken." })], log)[0].entries).toHaveLength(1);
  });

  it("puts an entry under the last heading above it", () => {
    const text = "Night of 13 Jan\nTap.\nNight of 14 Jan\nLamp broken.";
    const result = addMissedEntries([night("Night of 13 Jan"), night("Night of 14 Jan")], [raw({ excerpt: "Lamp broken." })], text);
    expect(result.map(({ entries }) => entries.length)).toEqual([0, 1]);
  });
});

describe("a log with several nights", () => {
  const log = "Notes for all shifts.\n\nNight of 13 Jan\nTap drips. Old remark here.\n\nNight of 14 Jan\nSecret later issue. Later remark here.";
  const nights = [
    night("Night of 13 Jan", { entries: [raw({ excerpt: "Tap drips." })] }),
    night("Night of 14 Jan", { morningDay: 15, entries: [raw({ excerpt: "Secret later issue." }), raw({ excerpt: "Not in the log." })] }),
  ];
  const messages = (selected: string) => checkProse(nights, log, selected).warnings.map(({ message }) => message).join(" ");

  it("quotes nothing from a later night", () => {
    expect(messages("2027-01-14")).toMatch(/“Notes for all shifts.” “Old remark here.”$/);
    expect(messages("2027-01-13")).toBe("");
  });

  it("quotes both nights when both are over", () => {
    expect(messages("2027-01-15")).toMatch(/excerpt is not in the log.*Old remark here.*Later remark here/);
  });
});
