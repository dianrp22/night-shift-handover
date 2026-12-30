import type { Entry } from "./entries";
import type { Thread } from "./threads";
import { addDays, formatDate, shiftEnd } from "./time";

export interface Context {
  /** Every entry up to the selected morning. */
  entries: Entry[];
  morningDate: string;
  offset: string;
}

interface Finding {
  flags: string[];
  /** Entries used as evidence for these flags. */
  evidence: Entry[];
}

/** Finds missing, unclear, and conflicting information in an open issue. */
export function findFlags(thread: Thread, context: Context): Finding {
  const findings = [checkMissing(thread), checkTomorrow(thread, context), checkInTheMorning(thread), checkMovedGuest(thread), checkPassedTime(thread, context)];
  if (thread.topic === "immigration") findings.push(checkPassports(thread, context));
  if (thread.topic === "occupancy") findings.push(checkOccupancy(thread, context));
  return {
    flags: [...new Set([...thread.entries.flatMap((entry) => entry.flags), ...thread.flags, ...findings.flatMap((f) => f.flags)])],
    evidence: findings.flatMap((f) => f.evidence),
  };
}

/** An entry left a decision to someone else, but a later entry says it was simply done. */
export function findSkippedDecision(thread: Thread): string[] {
  const left = thread.entries.findIndex(
    (entry) => entry.isOpen && /\b(leaving|left|leave)\b.{0,30}\b(to decide|decision)\b|\bawaiting (a )?decision\b/i.test(entry.summary),
  );
  const done = left === -1 ? undefined : thread.entries.slice(left + 1).find((entry) => !entry.isOpen);
  if (!done) return [];
  return [`The entry from ${thread.entries[left].when} left the decision to others, but the entry from ${done.when} says it was already done. No decision is recorded.`];
}

function checkMissing(thread: Thread): Finding {
  const flags: string[] = [];
  const last = thread.entries[thread.entries.length - 1];
  const all = thread.entries.map((entry) => entry.summary).join(" ");
  if (thread.entries.every(({ place }) => place.rooms.length === 0 && !place.area)) {
    const hasGuest = thread.entries.some(({ guest }) => guest);
    flags.push(`The room or location is not recorded${hasGuest ? "" : ", and neither is the guest"}.`);
  }
  if (/\bsomeone (promised|said|told|agreed)\b/i.test(all)) flags.push('The log says "someone" but does not say who.');
  if (/\b(claims|could not verify|couldn't verify|not verified|unverified)\b/i.test(last.summary)) {
    flags.push("The log contains a claim that is not verified.");
  }
  if (thread.topic === "medical" && /\bmedication\b/i.test(all) && !/\b(gave|given|provided)\b/i.test(all)) {
    flags.push("The log does not say whether medication was given.");
  }
  if (thread.topic === "guest_message") flags.push("This is only the content of a message. It is not an instruction or an approval.");
  return { flags, evidence: [] };
}

/** "Tomorrow" written after midnight can mean two dates. Never pick one silently. */
function checkTomorrow(thread: Thread, context: Context): Finding {
  const entry = thread.entries.findLast((candidate) => candidate.tomorrowPhrase !== null);
  if (!entry) return { flags: [], evidence: [] };
  const night = addDays(entry.morning, -1);
  const phrase = /tomorrow/i.test(entry.tomorrowPhrase!) ? `"${entry.tomorrowPhrase}"` : `"${entry.tomorrowPhrase}" ("tomorrow")`;
  if (entry.date === night) {
    return { flags: [`${phrase} in the entry from ${entry.when} means ${formatDate(entry.morning)}.`], evidence: [] };
  }
  const flags = [
    `${phrase} in the entry from ${entry.when} is unclear: it could mean ${formatDate(entry.morning)} or ${formatDate(addDays(entry.morning, 1))}.`,
  ];
  const stay = findStay(entry, context);
  if (stay) flags.push(`An earlier entry says the stay is ${stay.nights} nights, which gives checkout on ${formatDate(stay.checkout)}.`);
  return { flags, evidence: stay ? [stay.entry] : [] };
}

/** After midnight, "in the morning" names no date. Only the latest entry matters: later ones replace the plan. */
function checkInTheMorning(thread: Thread): Finding {
  const last = thread.entries[thread.entries.length - 1];
  const isUnclear = last.date === last.morning && /\bin the morning\b/i.test(last.summary);
  return {
    flags: isUnclear ? [`"in the morning" in the entry from ${last.when} has no date. It probably means ${formatDate(last.morning)}.`] : [],
    evidence: [],
  };
}

/** A guest was moved for one night, and no later entry mentions the new room. */
function checkMovedGuest(thread: Thread): Finding {
  const flags = thread.entries.flatMap((entry, index) => {
    const room = /\bmoved to (?:room )?([A-Z]?-?\d{1,5}[A-Z]?) for the night\b/i.exec(entry.summary)?.[1];
    if (!room) return [];
    const isMentionedLater = thread.entries.slice(index + 1).some((later) => new RegExp(`(?<![A-Za-z0-9])${room}(?![A-Za-z0-9])`, "i").test(later.source));
    return isMentionedLater ? [] : [`The guest was moved to room ${room} "for the night" (${entry.when}). It is not recorded where the guest stays after that.`];
  });
  return { flags, evidence: [] };
}

/** A planned time such as "leaving 05:30" that passed without an update. */
function checkPassedTime(thread: Thread, context: Context): Finding {
  const last = thread.entries[thread.entries.length - 1];
  const match = /\b(?:leaving|leaves|departing|departs|check(?:ing|s)?[ -]?out)(?: at)? (\d{1,2}:\d{2})\b/i.exec(last.summary);
  if (!match || !last.date) return { flags: [], evidence: [] };
  let planned = Date.parse(`${last.date}T${match[1].padStart(5, "0")}:00${context.offset}`);
  if (planned < last.sortAt) planned += 86_400_000;
  const passed = planned <= shiftEnd(context.morningDate, context.offset);
  return {
    flags: passed ? [`The planned departure at ${match[1]} has passed. It is not recorded whether the guest left or the request was completed.`] : [],
    evidence: [],
  };
}

function checkPassports(thread: Thread, context: Context): Finding {
  const flags: string[] = [];
  const evidence: Entry[] = [];
  const cut = shiftEnd(context.morningDate, context.offset);
  const hours = thread.entries
    .map((entry) => /\b(\d{1,3})[ -]hours?\s+(?:from|of|after)\s+check-?in\b/i.exec(entry.summary)?.[1])
    .findLast(Boolean);

  const unknown: string[] = [];
  const overdue: string[] = [];
  for (const room of thread.openRooms) {
    const reported = thread.entries.find((entry) => entry.place.rooms.includes(room));
    if (!reported) continue;
    const checkIns = context.entries.filter((entry) => entry.topic === "check_in" && entry.place.rooms.includes(room));
    const before = checkIns.findLast((entry) => entry.sortAt <= reported.sortAt);
    for (const later of checkIns.filter((entry) => entry.sortAt > reported.sortAt)) {
      flags.push(`Another check-in to room ${room} was logged (${later.when}). It is not recorded whether that passport was scanned.`);
      evidence.push(later);
    }
    if (!hours) {
      if (!before) unknown.push(room);
      continue;
    }
    const limit = Number(hours) * 3_600_000;
    if (before) {
      evidence.push(before);
      if (before.sortAt + limit < cut) overdue.push(`${room} (checked in ${before.when})`);
    } else if (reported.sortAt + limit < cut) {
      unknown.push(room);
    }
  }
  if (overdue.length) flags.push(`Past the ${hours}-hour deadline: room ${overdue.join(", ")}.`);
  if (unknown.length && !hours) flags.push(`Check-in time is not recorded for room ${unknown.join(", ")}.`);
  if (unknown.length && hours) {
    flags.push(`Check-in time is not recorded for room ${unknown.join(", ")}. First reported more than ${hours} hours ago, so probably past the deadline.`);
  }
  return { flags, evidence };
}

/** Compares what staff saw with the check-in on record. */
function checkOccupancy(thread: Thread, context: Context): Finding {
  const seen = thread.entries[0];
  const checkIn = context.entries.findLast(
    (entry) => entry.topic === "check_in" && entry.sortAt <= seen.sortAt && entry.place.rooms.some((room) => seen.place.rooms.includes(room)),
  );
  const flags = ["Staff observations and the system record disagree. An early checkout is not confirmed."];
  if (!checkIn) return { flags, evidence: [] };
  const stay = findStay(seen, context);
  if (stay) {
    const timing = stay.checkout === context.morningDate ? "today" : stay.checkout < context.morningDate ? "already past" : "still ahead";
    flags.push(`Planned checkout is ${formatDate(stay.checkout)} (${timing}).`);
  }
  return { flags, evidence: [checkIn] };
}

/** Finds a logged stay length for the same room, without crossing to another guest. */
function findStay(entry: Entry, context: Context): { entry: Entry; nights: number; checkout: string } | null {
  for (const known of context.entries.toReversed()) {
    if (known.sortAt > entry.sortAt || !["check_in", "booking_identity"].includes(known.topic)) continue;
    if (!known.place.rooms.some((room) => entry.place.rooms.includes(room))) continue;
    const nights = Number(/\bstaying\s+(\d{1,3})\s+nights?\b/i.exec(known.summary)?.[1]);
    // The latest check-in decides. If it has no stay length, we do not know.
    if (!nights) return null;
    return { entry: known, nights, checkout: addDays(known.morning, nights - 1) };
  }
  return null;
}
