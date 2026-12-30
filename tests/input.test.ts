import { describe, expect, it } from "vitest";
import { InputError, parseRequest } from "@/lib/handover/input";

const event = {
  id: "a1",
  timestamp: "2026-03-10T01:00:00+08:00",
  type: "maintenance",
  room: "12",
  guest: null,
  description: "Tap dripping.",
  status: "unresolved",
};
const body = {
  hotel: { id: "h1", name: "Test Hotel", timezone: "+08:00" },
  events: [event],
  proseText: "",
  morningDate: "2026-03-10",
};

describe("parseRequest", () => {
  it("accepts a valid request", () => {
    expect(parseRequest(body).events).toEqual([event]);
  });

  it.each([
    ["a list instead of an object", []],
    ["null", null],
    ["no hotel", { ...body, hotel: undefined }],
    ["a named timezone", { ...body, hotel: { ...body.hotel, timezone: "Asia/Singapore" } }],
    ["events that are not a list", { ...body, events: {} }],
    ["an event that is not an object", { ...body, events: ["x"] }],
    ["a missing proseText", { ...body, proseText: undefined }],
    ["an impossible date", { ...body, morningDate: "2026-02-30" }],
    ["a date in the wrong form", { ...body, morningDate: "10/03/2026" }],
    ["a bad timestamp", { ...body, events: [{ ...event, timestamp: "last night" }] }],
    ["a number as room", { ...body, events: [{ ...event, room: 12 }] }],
    ["a missing description", { ...body, events: [{ ...event, description: undefined }] }],
  ])("rejects %s", (_name, value) => {
    expect(() => parseRequest(value)).toThrow(InputError);
  });
});
