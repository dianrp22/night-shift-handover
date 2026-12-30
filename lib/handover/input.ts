import { isValidDate, isValidOffset, isValidTimestamp } from "./time";
import type { HandoverRequest, Hotel, HotelEvent } from "./types";

export class InputError extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join(" "));
    this.name = "InputError";
  }
}

type Fields = Record<string, unknown>;

function isObject(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Checks the whole body and reports every problem at once. Throws InputError. */
export function parseRequest(body: unknown): HandoverRequest {
  if (!isObject(body)) throw new InputError(["The body must be a JSON object."]);

  const problems: string[] = [];
  const text = (source: Fields, key: string, path: string): string => {
    const value = source[key];
    if (typeof value === "string" && value.trim() !== "") return value;
    problems.push(`${path} must be a non-empty string.`);
    return "";
  };
  const optionalText = (source: Fields, key: string, path: string): string | null => {
    const value = source[key];
    if (value === undefined || value === null) return null;
    if (typeof value === "string") return value.trim() === "" ? null : value;
    problems.push(`${path} must be a string or null.`);
    return null;
  };

  const hotel: Hotel = { id: "", name: "", timezone: "" };
  if (isObject(body.hotel)) {
    hotel.id = text(body.hotel, "id", "hotel.id");
    hotel.name = text(body.hotel, "name", "hotel.name");
    hotel.timezone = text(body.hotel, "timezone", "hotel.timezone");
    if (hotel.timezone && !isValidOffset(hotel.timezone)) {
      problems.push('hotel.timezone must be a UTC offset such as "+08:00".');
    }
  } else {
    problems.push("hotel must be an object.");
  }

  const morningDate = text(body, "morningDate", "morningDate");
  if (morningDate && !isValidDate(morningDate)) {
    problems.push("morningDate must be a real date in the form YYYY-MM-DD.");
  }
  if (typeof body.proseText !== "string") problems.push("proseText must be a string.");

  const events: HotelEvent[] = [];
  if (Array.isArray(body.events)) {
    body.events.forEach((event: unknown, index) => {
      const path = `events[${index}]`;
      if (!isObject(event)) {
        problems.push(`${path} must be an object.`);
        return;
      }
      const timestamp = text(event, "timestamp", `${path}.timestamp`);
      if (timestamp && !isValidTimestamp(timestamp)) {
        problems.push(`${path}.timestamp must be a real ISO 8601 time with a UTC offset.`);
      }
      events.push({
        id: text(event, "id", `${path}.id`),
        timestamp,
        type: text(event, "type", `${path}.type`),
        room: optionalText(event, "room", `${path}.room`),
        guest: optionalText(event, "guest", `${path}.guest`),
        description: text(event, "description", `${path}.description`),
        status: text(event, "status", `${path}.status`),
      });
    });
  } else {
    problems.push("events must be an array.");
  }

  if (problems.length > 0) throw new InputError(problems);
  return { hotel, events, proseText: body.proseText as string, morningDate };
}
