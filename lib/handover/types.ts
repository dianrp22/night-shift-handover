export type Priority = "act" | "pending" | "fyi";
export type State = "still_open" | "newly_resolved" | "new_tonight" | "resolved_earlier";

export interface Hotel {
  id: string;
  name: string;
  /** UTC offset such as "+08:00". */
  timezone: string;
}

export interface HotelEvent {
  id: string;
  timestamp: string;
  type: string;
  room: string | null;
  guest: string | null;
  description: string;
  status: string;
}

export interface HandoverRequest {
  hotel: Hotel;
  events: HotelEvent[];
  proseText: string;
  morningDate: string;
}

export const TOPIC_IDS = [
  "no_show",
  "immigration",
  "booking_identity",
  "safe",
  "occupancy",
  "checkout_request",
  "deposit",
  "aircon",
  "leak",
  "damage",
  "wifi",
  "medical",
  "noise",
  "food",
  "parcel",
  "staff_equipment",
  "guest_message",
  "check_in",
  "walk_in",
  "lost_keycard",
  "other",
] as const;
export type TopicId = (typeof TOPIC_IDS)[number];

export const PROSE_STATUSES = ["resolved", "unresolved", "pending", "assumed_resolved"] as const;
export type ProseStatus = (typeof PROSE_STATUSES)[number];

/** One issue from the free-text log, after the model's answer was checked against the log. */
export interface ProseEntry {
  /** Original words, taken from the log itself. */
  excerpt: string;
  /** English summary, or the original text if the summary failed a check. */
  summary: string;
  /** The morning on which this night shift ended, YYYY-MM-DD. */
  morningDate: string;
  /** Local time (HH:MM) if the log gives one. */
  time: string | null;
  topic: TopicId;
  /** Rooms the issue belongs to. A nearby room goes in `location`. */
  rooms: string[];
  /** Shared area in English, such as "3rd floor corridor near room 310". */
  location: string | null;
  guest: string | null;
  /** Use `assumed_resolved` when staff only guessed that it was solved. */
  status: ProseStatus;
  /** Word-for-word phrase meaning "tomorrow", in any language. */
  tomorrowPhrase: string | null;
  /** Problems found while checking this entry. */
  flags: string[];
}

export interface HandoverItem {
  topic: TopicId;
  /** The full statement: title and detail together. */
  text: string;
  /** Place and topic, such as "Room 5 – Wifi". */
  title: string;
  /** What was logged, and when. */
  detail: string;
  priority: Priority;
  state: State;
  refs: string[];
  /** Suggested next step. A proposal, not a logged fact. */
  action: string | null;
  /** Missing, unclear, or conflicting information. */
  flags: string[];
}

export interface Handover {
  morningDate: string;
  items: HandoverItem[];
  sources: Record<string, { text: string }>;
  warnings: string[];
}
