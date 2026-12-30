import { describe, expect, it } from "vitest";
import { buildHandover } from "@/lib/handover/build";
import { parseRequest } from "@/lib/handover/input";
import type { Handover } from "@/lib/handover/types";
import { actualRows, differences, expectedRows, readProjectFile } from "./fixtures/expected";
import { SAMPLE_NIGHTS } from "./fixtures/sample-prose";

const data = JSON.parse(readProjectFile("data/events.json"));
const proseText = readProjectFile("data/night-logs.md");
const handover = (day: string) =>
  buildHandover(parseRequest({ hotel: data.hotel, events: data.events, proseText, morningDate: `2026-05-${day}` }), SAMPLE_NIGHTS);

const may26 = handover("26");
const may27 = handover("27");
const may28 = handover("28");
const flagsOf = (result: Handover, title: string) => {
  const item = result.items.find((candidate) => candidate.title === title);
  if (!item) throw new Error(`No item "${title}"`);
  return item.flags.join(" ");
};

describe("mornings of 26, 27 and 28 May", () => {
  it.each([["26", may26, 5], ["27", may27, 8], ["28", may28, 11]] as const)("matches the reviewed list for %s May", (day, result, count) => {
    expect(differences(expectedRows(day), actualRows(result))).toEqual([]);
    expect(result.items).toHaveLength(count);
  });

  it.each([["26", may26], ["27", may27], ["28", may28]] as const)("uses nothing logged after 07:00 on %s May", (day, result) => {
    const cut = Date.parse(`2026-05-${day}T07:00:00+08:00`);
    const later = data.events.filter((event: { timestamp: string }) => Date.parse(event.timestamp) > cut);
    const everything = JSON.stringify(result);
    for (const event of later) {
      expect(everything).not.toContain(event.id);
      expect(everything).not.toContain(JSON.stringify(event.description).slice(1, 40));
    }
    expect(everything).not.toMatch(/48.hour|deadline|dispute|raises it again/i);
  });

  it.each([["26", may26], ["27", may27]] as const)("does not use or quote the free-text log on %s May", (_day, result) => {
    expect(result.warnings).toEqual([]);
    expect(Object.keys(result.sources).filter((id) => !id.startsWith("evt_"))).toEqual([]);
    expect(JSON.stringify(result)).not.toMatch(/Hi all|Coffee|compressor|\p{Script=Han}/u);
  });

  it("quotes only unused log text on 28 May", () => {
    expect(may28.warnings).toHaveLength(1);
    expect(may28.warnings[0]).toMatch(/not used in any item.*Hi all/);
  });

  it("says on 27 May which passports are new tonight and which one is older", () => {
    const text = may27.items.find(({ topic }) => topic === "immigration")!.text;
    expect(text).toMatch(/^Rooms 204, 207, 210, 211 .*Tonight \(27 May 02:05\).*rooms 207, 210, 211.*Also open: room 204 \(26 May 00:35\)/);
  });

  it("flags what is unclear on 26 May", () => {
    expect(flagsOf(may26, "Room 112 – Aircon")).toMatch(/115.*for the night/);
  });

  it("flags what is unclear on 27 May", () => {
    expect(flagsOf(may27, "Rooms 204, 207, 210, 211 – Passport reporting")).toMatch(/Check-in time is not recorded for room 207, 210, 211/);
    expect(flagsOf(may27, "Room 309 – Deposit")).toMatch(/"in the morning".*27 May 00:15/);
  });

  it("flags what is unclear on 28 May", () => {
    expect(flagsOf(may28, "Rooms 204, 207, 210, 211 – Passport reporting")).toMatch(/Another check-in to room 210/);
    expect(flagsOf(may28, "Room 208 – Room safe")).toMatch(/28 May or 29 May/);
    expect(flagsOf(may28, "Room 205 – Room occupancy")).toMatch(/early checkout is not confirmed/);
    expect(flagsOf(may28, "Room 312 – No-show charge")).toMatch(/left the decision to others.*No decision is recorded/);
    expect(flagsOf(may28, "Location not recorded – Wifi")).toMatch(/assumed.*location is not recorded/);
    // A later entry says that the guest is still in 115.
    expect(flagsOf(may28, "Room 112 – Aircon")).not.toMatch(/115/);
  });
});
