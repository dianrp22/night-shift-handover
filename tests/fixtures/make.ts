import type { HandoverRequest, HotelEvent, ProseEntry } from "@/lib/handover/types";

/** A made-up hotel in another timezone. Nothing here comes from the sample data. */
export const HOTEL = { id: "pine-lodge", name: "Pine Lodge", timezone: "-05:00" };

let count = 0;
export function event(time: string, description: string, extra: Partial<HotelEvent> = {}): HotelEvent {
  return {
    id: `pl-${++count}`,
    timestamp: `${time}:00-05:00`,
    type: "maintenance",
    room: null,
    guest: null,
    description,
    status: "unresolved",
    ...extra,
  };
}

export function prose(morningDate: string, excerpt: string, extra: Partial<ProseEntry> = {}): ProseEntry {
  return {
    excerpt,
    summary: excerpt,
    morningDate,
    time: null,
    topic: "other",
    rooms: [],
    location: null,
    guest: null,
    status: "unresolved",
    tomorrowPhrase: null,
    ...extra,
  };
}

export function request(morningDate: string, events: HotelEvent[], proseEntries: ProseEntry[] = []): HandoverRequest {
  return { hotel: HOTEL, events, proseText: proseEntries.map(({ excerpt }) => excerpt).join("\n\n"), morningDate };
}
