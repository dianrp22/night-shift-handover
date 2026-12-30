import type { Entry } from "./entries";
import { comparePlaces, type Match } from "./place";
import { TOPICS } from "./topics";
import type { TopicId } from "./types";
import { warn, type Warning } from "./warnings";

/** All entries about one issue, oldest first. */
export interface Thread {
  topic: TopicId;
  topicKey: string;
  entries: Entry[];
  isOpen: boolean;
  /** Rooms that are not finished yet. */
  openRooms: string[];
  /** Morning of the entry that closed the issue. */
  closedMorning: string | null;
  flags: string[];
}

/** The new entry says that it continues an older one. */
const REFERS_BACK = /\b(re:|regarding|update|again|still|follow(ing)?[- ]up|recurring)/i;

export function buildThreads(entries: Entry[]): { threads: Thread[]; warnings: Warning[] } {
  const threads: Thread[] = [];
  const unclear: { entry: Entry; created: Thread; others: Thread[] }[] = [];
  const sorted = [...entries].sort((a, b) => a.sortAt - b.sortAt || (a.id < b.id ? -1 : 1));

  for (const entry of sorted) {
    const matches = threads.map((thread) => ({ thread, match: matchThread(thread, entry) }));
    const same = matches.filter(({ match }) => match === "same").map(({ thread }) => thread);
    // Prefer an open issue, then the most recent one.
    const target = same.findLast((thread) => thread.isOpen) ?? same.at(-1);
    if (target) {
      addEntry(target, entry);
      continue;
    }
    const created: Thread = { topic: entry.topic, topicKey: entry.topicKey, entries: [], isOpen: false, openRooms: [], closedMorning: null, flags: [] };
    addEntry(created, entry);
    const others = matches.filter(({ match }) => match === "unsure").map(({ thread }) => thread);
    if (others.length > 0) unclear.push({ entry, created, others });
    threads.push(created);
  }
  // Two finished issues need no attention, even if they are related.
  const warnings = unclear.flatMap(({ entry, created, others }) => {
    const relevant = others.filter((other) => other.isOpen || created.isOpen);
    return relevant.length > 0 ? [unclearWarning(entry, relevant)] : [];
  });
  return { threads, warnings };
}

export function matchThread(thread: Thread, entry: Entry): Match {
  const topic = TOPICS[entry.topic];
  if (thread.topicKey !== entry.topicKey || topic.join === "none") return "different";

  const guests = compareGuests(thread, entry);
  if (topic.join === "place") {
    const places = thread.entries.map((known) => comparePlaces(known.place, entry.place));
    if (!places.includes("same")) {
      // An issue that is already closed is not worth an unclear match.
      return places.includes("unsure") && thread.isOpen ? "unsure" : "different";
    }
    if (topic.guestBound && guests === "different") return thread.isOpen ? "unsure" : "different";
    // Same room, but we do not know the topic.
    if (entry.topic === "other") return thread.isOpen ? "unsure" : "different";
  }
  if (thread.isOpen) return "same";
  // After an issue is closed, a new entry needs a clear link to reopen it.
  return REFERS_BACK.test(entry.summary) || (topic.guestBound && guests === "same") ? "same" : "unsure";
}

function compareGuests(thread: Thread, entry: Entry): Match {
  const known = thread.entries.flatMap(({ guest }) => (guest ? [nameParts(guest)] : []));
  if (!entry.guest || known.length === 0) return "unsure";
  const parts = nameParts(entry.guest);
  return known.some((other) => other.some((part) => parts.includes(part))) ? "same" : "different";
}

function nameParts(name: string): string[] {
  const titles = ["mr", "mrs", "ms", "miss", "dr"];
  return name.toLowerCase().split(/[\s.]+/).filter((part) => part.length > 1 && !titles.includes(part));
}

function addEntry(thread: Thread, entry: Entry): void {
  const rooms = entry.place.rooms;
  const earlier = [...thread.entries];
  thread.entries.push(entry);

  if (entry.isOpen) {
    if (earlier.length > 0 && !thread.isOpen) {
      thread.flags.push("An earlier entry says this was settled, but a later entry raises it again.");
    }
    thread.isOpen = true;
    thread.closedMorning = null;
    thread.openRooms = [...new Set([...thread.openRooms, ...rooms])];
    return;
  }

  // Without a time, we cannot say which entry of the same night came last.
  const isUntimed = entry.date === null;
  if (isUntimed && earlier.some((other) => other.isOpen && other.morning === entry.morning)) {
    thread.flags.push("Two entries from the same night disagree, and their order is not recorded. Kept open.");
    return;
  }

  const isHotelWide = TOPICS[thread.topic].join === "hotel";
  if (rooms.length === 0 && thread.openRooms.length > (isHotelWide ? 0 : 1)) {
    thread.flags.push("An entry says this is resolved, but does not say for which rooms. Kept open.");
    return;
  }
  if (rooms.length > 0) thread.openRooms = thread.openRooms.filter((room) => !rooms.includes(room));
  else thread.openRooms = [];
  if (thread.openRooms.length > 0) return;
  if (thread.isOpen || earlier.length === 0) thread.closedMorning = entry.morning;
  thread.isOpen = false;
}

/** One warning per entry, however many issues it could belong to. */
function unclearWarning(entry: Entry, others: Thread[]): Warning {
  const ids = others.slice(0, 5).flatMap((thread) => thread.entries.map(({ id }) => id));
  const more = others.length > 5 ? ` and ${others.length - 5} other issues` : "";
  return warn(
    "possible_same_issue",
    `${TOPICS[entry.topic].label}: ${ids.join(", ")}${more} and ${entry.id} may be about the same issue. They are kept separate because the logs do not make it clear.`,
  );
}
