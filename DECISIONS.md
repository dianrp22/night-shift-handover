# Decisions

Work in progress. Sections marked "To do" are filled in as the work happens.

## Time

- Start: 30 December 2026, 10:12 WIB
- Stop: to do

## Status

Project setup only. No handover features are built yet.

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

Open question: how to join entries that have no room number, such as the corridor leak near 215.

## Grounding and unclear input

To do.

## What we skipped, and why

To do.

## Where AI helped, and one claim we verified

To do.

## Limits on unseen input

To do.

## Hours 3 to 6

To do.

## One surprise

To do.
