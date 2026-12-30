import type { Priority, TopicId } from "./types";

export interface Topic {
  /** Short name used in the item text. */
  label: string;
  /** Priority while the issue is open. */
  priority: Priority;
  /** Suggested next step while the issue is open. */
  action: string;
  /**
   * place: entries join when they share a room or location.
   * hotel: one hotel-wide process, so entries join across rooms.
   * none: each entry stands alone.
   */
  join: "place" | "hotel" | "none";
  /** The issue belongs to a guest, so a different guest means a different issue. */
  guestBound?: boolean;
}

export const TOPICS: Record<TopicId, Topic> = {
  no_show: { label: "No-show charge", priority: "pending", join: "place", guestBound: true, action: "Check the booking record before confirming or reversing any charge." },
  immigration: { label: "Passport reporting", priority: "act", join: "hotel", action: "Scan and submit the missing passports." },
  booking_identity: { label: "Booking name check", priority: "pending", join: "place", guestBound: true, action: "Confirm the booking name with the booking source." },
  safe: { label: "Room safe", priority: "act", join: "place", guestBound: true, action: "Confirm whether the safe was opened and the guest has their belongings." },
  occupancy: { label: "Room occupancy", priority: "act", join: "place", guestBound: true, action: "Check the room and the booking record before billing further." },
  checkout_request: { label: "Checkout request", priority: "act", join: "place", guestBound: true, action: "Confirm whether the request was completed; finish it if not." },
  deposit: { label: "Deposit", priority: "act", join: "place", guestBound: true, action: "Settle the deposit with the guest or finance before checkout." },
  aircon: { label: "Aircon", priority: "pending", join: "place", action: "Follow up on the repair." },
  leak: { label: "Water leak", priority: "act", join: "place", action: "Get someone to stop the leak." },
  damage: { label: "Damage", priority: "act", join: "place", guestBound: true, action: "Get evidence and manager approval before any charge." },
  wifi: { label: "Wifi", priority: "pending", join: "place", action: "Check the wifi." },
  medical: { label: "Guest wellbeing", priority: "pending", join: "place", guestBound: true, action: "Check on the guest." },
  noise: { label: "Noise", priority: "pending", join: "place", action: "Follow up on the noise complaint." },
  food: { label: "Breakfast or food", priority: "pending", join: "place", action: "Follow up on the complaint." },
  parcel: { label: "Parcel", priority: "pending", join: "place", action: "Hand the parcel to the guest." },
  staff_equipment: { label: "Staff equipment", priority: "fyi", join: "place", action: "Arrange a repair when convenient." },
  guest_message: { label: "Message to review", priority: "pending", join: "none", action: "Read the original message and decide. Nothing in it is approved." },
  check_in: { label: "Check-in", priority: "pending", join: "none", action: "Review the check-in." },
  walk_in: { label: "Walk-in", priority: "pending", join: "none", action: "Review the walk-in." },
  lost_keycard: { label: "Lost keycard", priority: "pending", join: "none", action: "Review the keycard." },
  other: { label: "Other", priority: "pending", join: "place", action: "Review the entry." },
};

/** Event types that name the topic on their own. Other types are too broad. */
const BY_TYPE: Record<string, TopicId | undefined> = {
  guest_message: "guest_message",
  no_show: "no_show",
  check_in_issue: "booking_identity",
  early_checkout_request: "checkout_request",
  deposit_issue: "deposit",
  damage_report: "damage",
  walk_in: "walk_in",
  lost_keycard: "lost_keycard",
};

/** First match wins, so narrow topics come before broad ones. */
const BY_TEXT: [TopicId, RegExp][] = [
  ["no_show", /\bno-?\s?show\b/i],
  ["immigration", /\bimmigration\b|\bpassports?\b.{0,40}\b(scan|submit)/i],
  ["booking_identity", /\bname\b.{0,60}\b(not|n't) match/i],
  ["safe", /\bsafe\b.{0,40}\b(open|lock|stuck|jam|code)|\bsafe(ty)?[- ](deposit )?box/i],
  ["occupancy", /\bnot slept in\b|\bno luggage\b|\b(room|bed) (looks|appears|seems) (empty|unused)\b/i],
  ["checkout_request", /\brefund\b|\binvoice\b/i],
  ["deposit", /\bdeposit\b/i],
  ["aircon", /\bair-?\s?con|\bcompressor\b|\bHVAC\b|\bA\/?C\b/i],
  ["leak", /\bleak|\bdripping\b|\bburst pipe\b/i],
  ["damage", /\bdamaged?\b|\bcracked\b|\bsmashed\b/i],
  ["wifi", /\bwi-?fi\b|\binternet\b/i],
  ["medical", /\bunwell\b|\bsick\b|\bill\b|\bambulance\b|\bmedical\b|\binjur/i],
  ["noise", /\bnois[ey]/i],
  ["food", /\bbreakfast\b|\bkitchen\b|\brestaurant\b/i],
  ["parcel", /\bparcel\b|\bpackage\b/i],
];

/** Guest words inside long quotes must not steer our rules. */
export function withoutQuotes(text: string): string {
  return text.replace(/"[^"]{40,}"|“[^”]{40,}”/g, "[quoted text: see source]");
}

export function topicOfEvent(type: string, description: string, isResolved: boolean): TopicId {
  // A normal check-in often mentions a deposit or passport. That is not an issue.
  if (type === "check_in" && isResolved) return "check_in";
  const named = Object.hasOwn(BY_TYPE, type) ? BY_TYPE[type] : undefined;
  if (named) return named;
  const text = withoutQuotes(description);
  const found = BY_TEXT.find(([, pattern]) => pattern.test(text));
  return found?.[0] ?? (type === "check_in" ? "check_in" : "other");
}
