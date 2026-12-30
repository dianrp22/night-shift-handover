import { entryFromEvent, entryFromProse, type Entry } from "./entries";
import { findFlags, findSkippedDecision } from "./flags";
import { checkProse } from "./prose-check";
import type { RawNight } from "./prose-reader";
import { buildThreads, type Thread } from "./threads";
import { addDays } from "./time";
import { TOPICS } from "./topics";
import type { Handover, HandoverItem, HandoverRequest, HotelEvent, Priority, State } from "./types";
import { warn, type Warning } from "./warnings";

const URGENT = /\b(urgent|emergency|fire|smoke|flood(ed|ing)?|police|locked out)\b/i;
const PRIORITY_ORDER: Priority[] = ["act", "pending", "fyi"];

export interface Report {
  handover: Handover;
  /** Same warnings as in the handover, with codes for logging. */
  warnings: Warning[];
  proseEntryCount: number;
  /** Entries logged after the selected morning. */
  laterEntryCount: number;
}

export function buildHandover(request: HandoverRequest, nights: RawNight[]): Handover {
  return buildReport(request, nights).handover;
}

/** Builds the handover from checked input. Pure: same input, same output. */
export function buildReport(request: HandoverRequest, nights: RawNight[]): Report {
  const { morningDate, hotel } = request;
  if (request.events.length === 0 && request.proseText.trim() === "") {
    const warning = warn("empty_feed", "No input received; verify the feed.");
    return { handover: { morningDate, items: [], sources: {}, warnings: [warning.message] }, warnings: [warning], proseEntryCount: 0, laterEntryCount: 0 };
  }

  const { events, warnings } = giveUniqueIds(request.events);
  const prose = checkProse(nights, request.proseText, morningDate);
  warnings.push(...prose.warnings);

  const usedIds = new Set(events.map(({ id }) => id));
  const all = [
    ...events.map((event) => entryFromEvent(event, hotel.timezone)),
    ...prose.entries.map((entry, index) => entryFromProse(entry, uniqueId(`prose-${index + 1}`, usedIds), hotel.timezone)),
  ];
  const entries = all.filter((entry) => entry.morning <= morningDate).sort((a, b) => a.sortAt - b.sortAt);

  if (entries.length === 0) {
    warnings.push(warn("no_entries_yet", "No entries up to this morning; verify the feed."));
  } else if (!entries.some((entry) => entry.morning === morningDate)) {
    warnings.push(warn("no_entries_tonight", "No entries for the most recent shift; verify the feed. This does not mean the night was quiet."));
  }

  const joined = buildThreads(entries);
  warnings.push(...joined.warnings);

  const sources: [string, { text: string }][] = [];
  const items = joined.threads
    .flatMap((thread) => {
      const state = stateOf(thread, morningDate);
      if (!state) return [];
      const { flags, evidence } = thread.isOpen
        ? findFlags(thread, { entries, morningDate, offset: hotel.timezone })
        : { flags: [...thread.flags], evidence: [] };
      flags.push(...findSkippedDecision(thread));
      const used = [...new Set([...thread.entries, ...evidence])].sort((a, b) => a.sortAt - b.sortAt);
      sources.push(...used.map((entry): [string, { text: string }] => [entry.id, { text: entry.source }]));
      const title = `${placeLabel(thread)} – ${TOPICS[thread.topic].label}`;
      const detail = detailOf(thread, state, morningDate);
      const item: HandoverItem = {
        topic: thread.topic,
        text: `${title}. ${detail}`,
        title,
        detail,
        priority: priorityOf(thread),
        state,
        refs: used.map(({ id }) => id),
        action: thread.isOpen ? TOPICS[thread.topic].action : null,
        flags,
      };
      return [item];
    })
    .sort((a, b) => PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority));

  return {
    handover: { morningDate, items, sources: Object.fromEntries(sources), warnings: warnings.map(({ message }) => message) },
    warnings,
    proseEntryCount: prose.entries.length,
    laterEntryCount: all.length - entries.length,
  };
}

/** State depends on when the issue started, not on its last update. */
export function stateOf(thread: Thread, morningDate: string): State | null {
  const started = thread.entries[0].morning;
  if (started === morningDate) return "new_tonight";
  if (thread.isOpen) return "still_open";
  if (thread.closedMorning === morningDate) return "newly_resolved";
  // Mention a finished issue once more if it lasted several nights and closed the night before.
  const lastedNights = thread.closedMorning !== started;
  return lastedNights && thread.closedMorning === addDays(morningDate, -1) ? "resolved_earlier" : null;
}

export function priorityOf(thread: Thread): Priority {
  if (!thread.isOpen) return "fyi";
  if (thread.topic !== "guest_message" && thread.entries.some((entry) => entry.isOpen && URGENT.test(entry.summary))) return "act";
  if (thread.entries[thread.entries.length - 1].isAssumedResolved) return "fyi";
  return TOPICS[thread.topic].priority;
}

function detailOf(thread: Thread, state: State, morningDate: string): string {
  const last = thread.entries[thread.entries.length - 1];
  const isTonight = last.morning === morningDate;
  const logged = `${isTonight ? "Tonight" : "Last entry"} (${last.when}): ${withFullStop(last.summary)}`;
  const noUpdate = state === "still_open" && !isTonight ? " No update recorded since." : "";
  return `${logged}${noUpdate}${otherRooms(thread, last)}`;
}

/** Explains open rooms that the latest entry does not mention. */
function otherRooms(thread: Thread, last: Entry): string {
  const missing = thread.openRooms.filter((room) => !last.place.rooms.includes(room));
  const entries = missing.map((room) => thread.entries.findLast((entry) => entry.place.rooms.includes(room)));
  return [...new Set(entries)]
    .filter((entry) => entry !== undefined)
    .map((entry) => ` Also open: room ${entry.place.rooms.filter((room) => missing.includes(room)).join(", ")} (${entry.when}): ${withFullStop(entry.summary)}`)
    .join("");
}

function withFullStop(text: string): string {
  const trimmed = text.trim();
  return /[.!?。！？\]]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function placeLabel(thread: Thread): string {
  const rooms = thread.openRooms.length
    ? thread.openRooms
    : [...new Set(thread.entries.flatMap((entry: Entry) => entry.place.rooms))];
  if (rooms.length) return `${rooms.length > 1 ? "Rooms" : "Room"} ${rooms.join(", ")}`;
  const area = thread.entries.find((entry) => entry.place.area)?.place.area?.label;
  return area ? area[0].toUpperCase() + area.slice(1) : "Location not recorded";
}

function uniqueId(id: string, used: Set<string>): string {
  let candidate = id;
  for (let count = 2; used.has(candidate); count++) candidate = `${id}#${count}`;
  used.add(candidate);
  return candidate;
}

/** The same event sent twice counts once. Different events with one ID are both kept. */
function giveUniqueIds(events: HotelEvent[]): { events: HotelEvent[]; warnings: Warning[] } {
  const warnings: Warning[] = [];
  const seen = new Set<string>();
  const used = new Set<string>();
  const unique: HotelEvent[] = [];
  for (const event of events) {
    const content = JSON.stringify(event);
    if (seen.has(content)) {
      warnings.push(warn("duplicate_event", `Event ${event.id} was sent more than once. The copy is ignored.`));
      continue;
    }
    seen.add(content);
    const id = uniqueId(event.id, used);
    if (id !== event.id) warnings.push(warn("shared_event_id", `Different events share the ID ${event.id}. One is shown as ${id}.`));
    unique.push({ ...event, id });
  }
  return { events: unique, warnings };
}
