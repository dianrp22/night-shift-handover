const DAY_MS = 86_400_000;
const SHIFT_END_MINUTES = 7 * 60;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00Z`);
  // The round trip rejects dates such as 30 February.
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

export function isValidOffset(value: string): boolean {
  const match = /^[+-](\d{2}):(\d{2})$/.exec(value);
  return match !== null && Number(match[1]) <= 14 && Number(match[2]) <= 59;
}

/** Requires an explicit offset. Without one the moment is ambiguous. */
export function isValidTimestamp(value: string): boolean {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) return false;
  const [, date, hour, minute, second, zone] = match;
  return (
    isValidDate(date) &&
    Number(hour) <= 23 &&
    Number(minute) <= 59 &&
    Number(second ?? 0) <= 59 &&
    (zone === "Z" || isValidOffset(zone)) &&
    !Number.isNaN(Date.parse(value))
  );
}

function offsetMs(offset: string): number {
  const sign = offset.startsWith("-") ? -1 : 1;
  const [hours, minutes] = offset.slice(1).split(":").map(Number);
  return sign * (hours * 60 + minutes) * 60_000;
}

/** 07:00 on the given date in the hotel's timezone, as epoch milliseconds. */
export function shiftEnd(morningDate: string, offset: string): number {
  return Date.parse(`${morningDate}T00:00:00Z`) + SHIFT_END_MINUTES * 60_000 - offsetMs(offset);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The handover morning an entry belongs to: the first 07:00 at or after it. */
export function morningOf(at: number, offset: string): string {
  const date = localDate(at, offset);
  return at <= shiftEnd(date, offset) ? date : addDays(date, 1);
}

export function localDate(at: number, offset: string): string {
  return new Date(at + offsetMs(offset)).toISOString().slice(0, 10);
}

export function localTime(at: number, offset: string): string {
  return new Date(at + offsetMs(offset)).toISOString().slice(11, 16);
}

/** "2026-05-30" becomes "30 May". */
export function formatDate(date: string): string {
  return `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
}
