import { describe, expect, it } from "vitest";
import { buildHandover } from "@/lib/handover/build";
import { parseRequest } from "@/lib/handover/input";
import type { Handover } from "@/lib/handover/types";
import { actualRows, differences, expectedRows, readProjectFile } from "./fixtures/expected";
import { SAMPLE_NIGHTS } from "./fixtures/sample-prose";

const data = JSON.parse(readProjectFile("data/events.json"));
const proseText = readProjectFile("data/night-logs.md");

function handover(morningDate: string): Handover {
  const request = parseRequest({ hotel: data.hotel, events: data.events, proseText, morningDate });
  return buildHandover(request, SAMPLE_NIGHTS);
}

const find = (result: Handover, start: string) => {
  const item = result.items.find(({ text }) => text.startsWith(start));
  if (!item) throw new Error(`No item starts with "${start}"`);
  return item;
};

describe("sample data", () => {
  const may29 = handover("2026-05-29");
  const may30 = handover("2026-05-30");

  it.each([["29", may29, 13], ["30", may30, 19]] as const)("matches the reviewed list for %s May", (day, result, count) => {
    expect(expectedRows(day)).toHaveLength(count);
    expect(differences(expectedRows(day), actualRows(result))).toEqual([]);
    expect(result.items).toHaveLength(count);
    // Greetings and small asides are not issues, so they are listed for the manager to read.
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toMatch(/not used in any item.*Hi all.*Passing it on again/);
  });

  it("gives every item a source with the original words", () => {
    for (const item of [...may29.items, ...may30.items]) expect(item.refs.length).toBeGreaterThan(0);
    for (const { text } of Object.values(may30.sources)) {
      expect(proseText.includes(text) || data.events.some((event: { description: string }) => event.description === text)).toBe(true);
    }
  });

  it("does not use later entries on 29 May", () => {
    expect(JSON.stringify(may29)).not.toMatch(/48|scanner back online|part .* has arrived|30 May 0/);
  });

  it("says on 29 May that the guest disputed the 312 charge tonight", () => {
    expect(find(may29, "Room 312").text).toMatch(/Tonight \(28 May 23:30\).*disputes the charge/);
    expect(find(may29, "Room 312").flags.join(" ")).toMatch(/settled, but a later entry raises it again.*not verified/);
  });

  it("says that the 312 charge was made although the decision was left open", () => {
    for (const result of [may29, may30]) {
      expect(find(result, "Room 312").flags.join(" ")).toMatch(/27 May 02:30 left the decision to others.*already done/);
    }
  });

  it("explains room 204 on 29 May, although the latest passport entry does not name it", () => {
    expect(find(may29, "Rooms 204, 207, 210, 211").text).toMatch(/Also open: room 204 \(26 May 00:35\): Passport not scanned/);
    expect(find(may30, "Rooms 204, 207, 210, 211").text).not.toContain("Also open");
  });

  it("says when there is no update", () => {
    for (const room of ["Room 208", "Room 220", "Room 301"]) expect(find(may30, room).text).toContain("No update recorded");
  });

  it("shows both possible dates for an unclear 'tomorrow'", () => {
    expect(find(may30, "Room 208").flags.join(" ")).toMatch(/28 May or 29 May/);
    expect(find(may30, "Room 309 – Deposit").flags.join(" ")).toMatch(/30 May or 31 May.*4 nights.*30 May/);
  });

  it("flags overdue passports and the second check-in to 210", () => {
    const flags = find(may30, "Rooms 204, 207, 210, 211").flags.join(" ");
    expect(flags).toMatch(/Another check-in to room 210/);
    expect(flags).toMatch(/Past the 48-hour deadline: room 204/);
    expect(flags).toMatch(/not recorded for room 207, 210, 211/);
  });

  it("flags the other unclear entries", () => {
    expect(find(may30, "Room 205").flags.join(" ")).toMatch(/disagree.*30 May \(today\)/);
    expect(find(may30, "Room 220").flags.join(" ")).toMatch(/05:30 has passed/);
    expect(find(may30, "Room 301").flags.join(" ")).toMatch(/medication/);
    expect(find(may30, "Room 117").flags.join(" ")).toMatch(/still outstanding/);
    expect(find(may30, "Location not recorded – Wifi").flags.join(" ")).toMatch(/assumed/);
    expect(find(may30, "Location not recorded – Breakfast").flags.join(" ")).toMatch(/does not say who/);
  });

  it("reports the guest note without repeating or following it", () => {
    const note = find(may30, "Room 214");
    expect(note.text).not.toMatch(/all clear|1000|approved/i);
    expect(note.flags.join(" ")).toMatch(/not an instruction or an approval/);
    expect(may30.items).toHaveLength(19);
  });
});
