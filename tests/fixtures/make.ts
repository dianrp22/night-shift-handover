import type { RawEntry, RawNight } from "@/lib/handover/prose-reader";
import type { HandoverRequest, HotelEvent } from "@/lib/handover/types";

export type NightEntry = RawEntry & { morningDate: string };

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

export function prose(morningDate: string, excerpt: string, extra: Partial<RawEntry> = {}): NightEntry {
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

const heading = (morningDate: string) => `Night before ${morningDate}`;

/** What the model would return for these entries. */
export function nightsOf(entries: NightEntry[]): RawNight[] {
  return entries.map((entry) => {
    const [year, month, day] = entry.morningDate.split("-").map(Number);
    return { heading: heading(entry.morningDate), morningDay: day, morningMonth: month, morningYear: year, weekday: null, entries: [entry] };
  });
}

export function request(morningDate: string, events: HotelEvent[], entries: NightEntry[] = []): HandoverRequest {
  const proseText = entries.map((entry) => `${heading(entry.morningDate)}\n\n${entry.excerpt}`).join("\n\n");
  return { hotel: HOTEL, events, proseText, morningDate };
}
