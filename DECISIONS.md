# Decisions

Work in progress. Sections marked "To do" are filled in as the work happens.

## Time

- Start: 30 December 2026, 10:12 WIB
- Stop: to do

## Status

Built: input checks, the 07:00 cut, joining across nights, state and priority rules, and `POST /handover`.

Not built yet: the Gemini reader, the browser view, and structured logging. Until the reader exists, a request with free text returns 503 instead of ignoring the text.

## Decisions so far

- **Expected results first.** Claude drafted the results for 29 and 30 May from the data. Dian reviewed and corrected them before any code was written. See `docs/expected-results.md`.
- **Next.js on Vercel.** One project serves both the JSON endpoint and the browser view.
- **Gemini only reads the free-text log.** Planned: our own code decides state, priority, and which entries belong together, so repeated requests stay consistent.
- **Model: `gemini-3.5-flash-lite`.** Google's docs list it as stable, with structured output supported and no shutdown date announced. Checked on 30 December 2026 at https://aistudio.google.com/docs/models/gemini-3.5-flash-lite.

## Reconciliation across nights

Agreed rules:

- State depends on when the issue started, not on its last update. Example: on 29 May the room 312 dispute is `still_open`, because the issue started in `evt_0010`.
- No update does not mean solved. Rooms 208 and 220 stay `act` on 30 May with "no update recorded".
- Old routine events are not listed.

How entries are joined (`lib/handover/threads.ts`):

- Each entry gets a topic and a place. Two entries join when both match.
- A place is a room, or an area such as "corridor, floor 2, near room 215". Areas match on floor, name, and nearby room.
- If a match is possible but not clear, the entries stay separate and the response has a warning.
- For guest issues such as deposits, a different guest means a different issue.
- After an issue is closed, a new entry reopens it only if it refers back ("again", "update") or names the same guest.
- Passport reporting is the one exception to "same room": it is one hotel-wide process, so rooms share one item. Each room is closed separately.

An entry logged between 07:00 and 23:00 belongs to the next morning's handover, so it is not lost.

A finished issue that lasted several nights is shown for one more morning as `resolved_earlier`, then dropped.

## Grounding and unclear input

- Item text quotes the latest entry with its date and time. For free text it uses the model's short English summary, and the original words are in `sources`.
- An entry from the model is dropped with a warning if its excerpt is not in the log.
- `action` is a fixed suggestion for each topic, not a logged fact.
- `flags` lists what is missing, unclear, or conflicting.
- Long quoted text inside an entry is not repeated and cannot affect topic or priority.

To do: check the model's summary against its excerpt, and check that no part of the log was skipped.

## What we skipped, and why

To do.

## Where AI helped, and one claim we verified

To do.

## Limits on unseen input

- Topics of structured events come from English keywords. Other wording or languages become "Other": still shown, but not joined.
- Priority comes from a fixed table per topic, plus a few urgent words such as "fire". The table is our judgment.
- "Tomorrow" is only detected in English for structured events.
- If a room changes guests and a later entry has no guest name, it may join the earlier guest's open issue.
- Timezones must be UTC offsets such as `+08:00`. Names such as `Asia/Singapore` are rejected.

## Hours 3 to 6

To do.

## One surprise

To do.
