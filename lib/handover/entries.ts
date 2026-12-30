import { normalizeRoom, parseArea, placeOfEvent, type Place } from "./place";
import { formatDate, addDays, localDate, localTime, morningOf, shiftEnd } from "./time";
import { topicOfEvent, withoutQuotes } from "./topics";
import type { HotelEvent, ProseEntry, TopicId } from "./types";

/** One log entry in a common shape, from either input format. */
export interface Entry {
  id: string;
  /** Original words. Shown as evidence. */
  source: string;
  /** Short English wording used in the item text. */
  summary: string;
  topic: TopicId;
  /** Groups `other` entries by event type, so unrelated ones do not meet. */
  topicKey: string;
  place: Place;
  guest: string | null;
  isOpen: boolean;
  isAssumedResolved: boolean;
  /** Handover morning this entry belongs to. */
  morning: string;
  sortAt: number;
  /** Local calendar date, or null when only the night is known. */
  date: string | null;
  when: string;
  tomorrowPhrase: string | null;
  /** Problems found while reading this entry. */
  flags: string[];
}

/** For a food complaint, the kitchen is the subject. It does not say where the guest is. */
function placeForTopic(topic: TopicId, place: Place): Place {
  const isKitchen = place.area?.name === "kitchen" || place.area?.name === "restaurant";
  return topic === "food" && isKitchen ? { ...place, area: null } : place;
}

const OUTSTANDING = /\b(holding|awaiting|not yet|still (open|not|needs?|waiting|pending|broken)|needs? (to|repair|follow)|to be (collected|fixed|paid))\b/i;
const DONE = /\b(is|was|been|now) (now )?(fixed|resolved|settled|paid|collected|completed)\b/i;

export function entryFromEvent(event: HotelEvent, offset: string): Entry {
  const at = Date.parse(event.timestamp);
  const summary = withoutQuotes(event.description);
  const flags: string[] = [];
  const saysResolved = event.status === "resolved";

  let isOpen = !saysResolved;
  if (saysResolved && OUTSTANDING.test(summary)) {
    isOpen = true;
    flags.push('The status is "resolved", but the text says something is still outstanding.');
  } else if (isOpen && DONE.test(summary)) {
    flags.push(`The status is "${event.status}", but the text suggests it is done. Kept open.`);
  }
  if (!["resolved", "unresolved", "pending"].includes(event.status)) {
    flags.push(`Unknown status "${event.status}". Kept open.`);
  }

  const topic = topicOfEvent(event.type, event.description, saysResolved);
  const date = localDate(at, offset);
  return {
    id: event.id,
    source: event.description,
    summary,
    topic,
    topicKey: topic === "other" ? `other:${event.type}` : topic,
    place: placeForTopic(topic, placeOfEvent(event.room, summary)),
    guest: event.guest,
    isOpen,
    isAssumedResolved: false,
    morning: morningOf(at, offset),
    sortAt: at,
    date,
    when: `${formatDate(date)} ${localTime(at, offset)}`,
    tomorrowPhrase: /\btomorrow\b/i.exec(summary)?.[0] ?? null,
    flags,
  };
}

export function entryFromProse(prose: ProseEntry, id: string, offset: string): Entry {
  const night = addDays(prose.morningDate, -1);
  // Without a time, sort at the end of the shift.
  let date: string | null = null;
  let sortAt = shiftEnd(prose.morningDate, offset);
  if (prose.time) {
    date = prose.time <= "07:00" ? prose.morningDate : night;
    sortAt = Date.parse(`${date}T${prose.time}:00${offset}`);
  }
  return {
    id,
    source: prose.excerpt,
    summary: withoutQuotes(prose.summary),
    topic: prose.topic,
    topicKey: prose.topic === "other" ? "other:prose" : prose.topic,
    place: placeForTopic(prose.topic, {
      rooms: prose.rooms.map(normalizeRoom),
      area: prose.location ? parseArea(prose.location) ?? { label: prose.location, name: prose.location.toLowerCase(), floor: null, nearRoom: null } : null,
    }),
    guest: prose.guest,
    isOpen: prose.status !== "resolved",
    isAssumedResolved: prose.status === "assumed_resolved",
    morning: prose.morningDate,
    sortAt,
    date,
    when: prose.time && date ? `${formatDate(date)} ${prose.time}` : `night of ${formatDate(night)} to ${formatDate(prose.morningDate)}`,
    tomorrowPhrase: prose.tomorrowPhrase,
    flags: prose.status === "assumed_resolved" ? ["Staff assumed this was solved. Nothing confirms it."] : [],
  };
}

const squash = (text: string) => text.replace(/\s+/g, " ").trim();

/** Keeps only entries whose excerpt really exists in the log. */
export function checkExcerpts(entries: ProseEntry[], proseText: string): { valid: ProseEntry[]; warnings: string[] } {
  const log = squash(proseText);
  const valid: ProseEntry[] = [];
  const warnings: string[] = [];
  for (const entry of entries) {
    const excerpt = squash(entry.excerpt);
    if (excerpt === "" || !log.includes(excerpt)) {
      warnings.push("An entry read from the night log was left out because its excerpt is not in the log. Check the original log.");
      continue;
    }
    const hasPhrase = entry.tomorrowPhrase !== null && excerpt.includes(squash(entry.tomorrowPhrase));
    valid.push({ ...entry, tomorrowPhrase: hasPhrase ? entry.tomorrowPhrase : null });
  }
  return { valid, warnings };
}
