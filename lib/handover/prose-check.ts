import type { RawEntry, RawNight } from "./prose-reader";
import { addDays, formatDate, isValidDate } from "./time";
import type { ProseEntry } from "./types";
import { warn, type Warning } from "./warnings";

/** Log text that the model's answer does not use, joined per line so that one issue stays together. */
export function findMissedText(nights: RawNight[], proseText: string): string[] {
  const covered = nights.flatMap((night) => {
    const heading = night.heading ? locate(proseText, night.heading) : null;
    const excerpts = night.entries.map((entry) => locate(proseText, entry.excerpt));
    return [heading && lineAround(proseText, heading), ...excerpts].filter((range) => range !== null);
  });
  const lines = new Map<number, string[]>();
  for (const { text, start } of uncoveredPieces(proseText, covered)) {
    const line = proseText.lastIndexOf("\n", start) + 1;
    lines.set(line, [...(lines.get(line) ?? []), text]);
  }
  return [...lines.values()].map((pieces) => pieces.join(" "));
}

/** Adds entries from a second read. Entries that overlap known ones are repeats and are ignored. */
export function addMissedEntries(nights: RawNight[], missed: RawEntry[], proseText: string): RawNight[] {
  const known = nights.flatMap((night) =>
    night.entries.flatMap((entry) => {
      const range = locate(proseText, entry.excerpt);
      return range ? [{ ...range, entry }] : [];
    }),
  );
  const result = nights.map((night) => ({ ...night, entries: [...night.entries] }));
  if (result.length === 0) {
    result.push({ heading: null, morningDay: null, morningMonth: null, morningYear: null, weekday: null, entries: [] });
  }
  for (const entry of missed) {
    const range = locate(proseText, entry.excerpt);
    if (!range || known.some(({ start, end }) => range.start < end && start < range.end)) continue;
    // "Passing it on again" after an issue is a comment on it, not a new issue.
    const line = lineAround(proseText, range);
    const isComment = known.some(
      ({ start, entry: other }) =>
        start >= line.start && start < line.end && other.topic === entry.topic &&
        !entry.rooms.some((room) => hasWord(entry.excerpt, room) && !other.rooms.includes(room)),
    );
    if (isComment) continue;
    known.push({ ...range, entry });
    // The entry belongs to the last night heading above it.
    const night = result.findLast(({ heading }) => {
      const at = heading ? locate(proseText, heading) : null;
      return at !== null && at.start < range.start;
    });
    (night ?? result[0]).entries.push(entry);
  }
  return result;
}

/** The model's answer after every claim was compared with the log. */
export interface CheckedProse {
  entries: ProseEntry[];
  warnings: Warning[];
}

export function checkProse(nights: RawNight[], proseText: string, morningDate: string): CheckedProse {
  const warnings: Warning[] = [];
  const entries: ProseEntry[] = [];
  const covered: Range[] = [];

  for (const night of nights) {
    const heading = night.heading ? locate(proseText, night.heading) : null;
    if (heading) covered.push(lineAround(proseText, heading));
    const date = resolveMorning(night, heading !== null, morningDate);
    // A later night must not appear on this morning, not even in a warning.
    const isLater = heading !== null && date.morning > morningDate;
    if (isLater) covered.push(laterText(proseText, heading, nights, morningDate));
    else if (date.warning) warnings.push(date.warning);

    for (const raw of night.entries) {
      const range = locate(proseText, raw.excerpt);
      if (!range) {
        if (isLater) continue;
        warnings.push(warn("excerpt_not_in_log", "An entry read from the night log was left out because its excerpt is not in the log. Check the original log."));
        continue;
      }
      covered.push(range);
      entries.push(checkEntry(raw, proseText.slice(range.start, range.end), date.morning));
    }
  }

  const missed = uncoveredText(proseText, covered);
  if (missed.length > 0) {
    warnings.push(warn("log_not_covered", `Some of the night log is not used in any item. Please read it: ${missed.map((text) => `“${text}”`).join(" ")}`));
  }
  return { entries, warnings };
}

/** The section of a later night: from its heading to the next one. */
function laterText(proseText: string, heading: Range, nights: RawNight[], morningDate: string): Range {
  const sections = nights.flatMap((night) => {
    const range = night.heading ? locate(proseText, night.heading) : null;
    return range ? [{ start: lineAround(proseText, range).start, isLater: resolveMorning(night, true, morningDate).morning > morningDate }] : [];
  });
  const end = Math.min(proseText.length, ...sections.map(({ start }) => start).filter((start) => start > heading.start));
  // If every night in the log is later, its introduction was also written later.
  const isWholeLogLater = sections.length === nights.length && sections.every((section) => section.isLater);
  return { start: isWholeLogLater ? 0 : lineAround(proseText, heading).start, end };
}

/** Removes or flags every field that the excerpt does not support. */
export function checkEntry(raw: RawEntry, excerpt: string, morningDate: string): ProseEntry {
  const flags: string[] = [];
  const known = numbersIn(excerpt);

  const rooms = raw.rooms.filter((room) => hasWord(excerpt, room.replace(/^rooms?\s+/i, "")));
  if (rooms.length < raw.rooms.length) flags.push("A room number from the automatic reading is not in the original text and was removed.");

  let location = raw.location;
  if (location && !isSubset(numbersIn(location), known)) {
    location = null;
    flags.push("A location from the automatic reading is not in the original text and was removed.");
  }

  const isEnglish = !/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(raw.summary);
  const isSupported = isEnglish && isSubset(numbersIn(raw.summary), known);
  if (!isSupported) flags.push("The automatic summary did not match the original text, so the original text is shown.");

  return {
    excerpt,
    summary: isSupported ? raw.summary : excerpt,
    morningDate,
    time: raw.time && known.has(raw.time) ? raw.time : null,
    topic: raw.topic,
    rooms,
    location,
    guest: raw.guest && excerpt.includes(raw.guest) ? raw.guest : null,
    status: raw.status,
    tomorrowPhrase: raw.tomorrowPhrase && excerpt.includes(raw.tomorrowPhrase) ? raw.tomorrowPhrase : null,
    flags,
  };
}

/** Logs often leave out the year. Use the year closest to the selected morning. */
function resolveMorning(night: RawNight, hasHeading: boolean, morningDate: string): { morning: string; warning?: Warning } {
  const { morningDay: day, morningMonth: month } = night;
  if (day !== null && month !== null && hasHeading) {
    const selectedYear = Number(morningDate.slice(0, 4));
    const years = night.morningYear ? [night.morningYear] : [selectedYear - 1, selectedYear, selectedYear + 1];
    const pad = (value: number) => String(value).padStart(2, "0");
    const distance = (date: string) => Math.abs(Date.parse(date) - Date.parse(morningDate));
    const morning = years
      .map((year) => `${year}-${pad(month)}-${pad(day)}`)
      .filter(isValidDate)
      .sort((a, b) => distance(a) - distance(b))[0];
    // The heading must name this date or the evening before it.
    const inHeading = morning && [morning, addDays(morning, -1)].some((date) => numbersIn(night.heading!).has(String(Number(date.slice(8)))));
    if (inHeading) {
      const weekdayFits = night.weekday === null || new Date(morning).getUTCDay() === night.weekday;
      return weekdayFits
        ? { morning }
        : { morning, warning: warn("log_date_unclear", `The weekday and date in the night log do not fit together. It is read as the morning of ${formatDate(morning)} ${morning.slice(0, 4)}.`) };
    }
  }
  return {
    morning: morningDate,
    warning: warn("log_date_unclear", `Part of the night log has no clear date. It is treated as the night before ${formatDate(morningDate)}.`),
  };
}

interface Range {
  start: number;
  end: number;
}

/** Finds the exact text. Only spaces and line breaks may differ. */
function locate(text: string, part: string): Range | null {
  const words = part.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const pattern = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
  const match = new RegExp(pattern, "u").exec(text);
  return match ? { start: match.index, end: match.index + match[0].length } : null;
}

function lineAround(text: string, range: Range): Range {
  const end = text.indexOf("\n", range.end);
  return { start: text.lastIndexOf("\n", range.start) + 1, end: end === -1 ? text.length : end };
}

/** Sentences, or parts of them, that no excerpt uses. */
export function uncoveredText(text: string, covered: Range[]): string[] {
  return uncoveredPieces(text, covered).map((piece) => piece.text);
}

function uncoveredPieces(text: string, covered: Range[]): { text: string; start: number }[] {
  const isCovered = new Uint8Array(text.length);
  for (const { start, end } of covered) isCovered.fill(1, start, end);

  const missed: { text: string; start: number }[] = [];
  const pieces = /[^\n]+?(?:[.!?](?=\s|$)|[。！？]|(?=\n)|$)/g;
  for (const piece of text.matchAll(pieces)) {
    let rest = "";
    for (let i = piece.index; i < piece.index + piece[0].length; i++) if (!isCovered[i]) rest += text[i];
    rest = rest.replace(/^[\s>*•–—-]+/, "").trim();
    // A plain title without a date carries no issue.
    if (/^#+\s/.test(rest) && !/\d/.test(rest)) continue;
    const letters = rest.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
    const dense = rest.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)?.length ?? 0;
    if (letters + dense * 2 >= 8) missed.push({ text: rest, start: piece.index });
  }
  return missed;
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const HAN_DIGITS: Record<string, number> = { 一: 1, 二: 2, 两: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };

/** Numbers in one common form, so "1am" equals "01:00" and "两" equals "2". */
export function numbersIn(text: string): Set<string> {
  const found = new Set<string>();
  const addTime = (hour: number, minute: number) => found.add(`${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`);
  const rest = text
    .replace(/\b(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m\b\.?/gi, (_, hour, minute, half) => {
      addTime((Number(hour) % 12) + (half.toLowerCase() === "p" ? 12 : 0), Number(minute ?? 0));
      return " ";
    })
    .replace(/\b(\d{1,2}):(\d{2})\b/g, (_, hour, minute) => {
      addTime(Number(hour), Number(minute));
      return " ";
    });
  for (const [number] of rest.matchAll(/\d+(?:[.,]\d+)*/g)) {
    const value = number.replace(/,(?=\d{3}\b)/g, "");
    found.add(/^\d+$/.test(value) ? String(Number(value)) : value);
  }
  for (const [word] of rest.toLowerCase().replace(/\b(no|any|some|every) ?one\b/g, " ").matchAll(/\b[a-z]+\b/g)) {
    const value = NUMBER_WORDS.indexOf(word);
    if (value !== -1) found.add(String(value));
  }
  for (const [digit, value] of Object.entries(HAN_DIGITS)) if (rest.includes(digit)) found.add(String(value));
  return found;
}

function isSubset(part: Set<string>, whole: Set<string>): boolean {
  return [...part].every((value) => whole.has(value));
}

function hasWord(text: string, word: string): boolean {
  const escaped = word.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return escaped !== "" && new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, "i").test(text);
}
