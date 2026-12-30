# Decisions

## Time

- Session 1: 30 December 2026, 10:12 to 11:55 WIB, 1 hour 43 minutes. Dian had read the brief and the data before this time.
- Session 2: 30 December 2026, 12:11 to 12:21 WIB, 10 minutes. We added the mornings of 26, 27 and 28 May.
- Session 3: 30 December 2026, 12:43 to 12:47 WIB, 4 minutes. Final check and small text edits in the docs. No app code changed.
- Total: 1 hour 57 minutes in these three sessions. From the first start to the last session's end it was 2 hours 35 minutes. Dian used part of the breaks to review the page and the wording with a separate AI chat, so the real work time is between these two numbers and probably over 2 hours.

## Status

Built: input checks, the 07:00 cut, joining across nights, state and priority rules, the Gemini reader, structured JSON logs, `POST /handover`, and the browser page.

## Decisions so far

- **Expected results first.** Claude drafted the results for 29 and 30 May from the data. Dian reviewed them, with help from a separate AI chat, and corrected room 312 before any code was written. The lists for 26, 27 and 28 May were added in session 2 and committed before we ran the app for those mornings. Claude had already seen an earlier app result for 28 May, so that list is not fully independent. See `docs/expected-results.md`.
- **Next.js on Vercel.** One project serves both the JSON endpoint and the browser view.
- **Gemini only reads the free-text log.** Our own code decides state, priority, and which entries belong together, so repeated requests stay consistent.
- **Model: `gemini-3.5-flash-lite`.** Google's docs list it as stable, with structured output supported and no shutdown date announced. Checked on 30 December 2026 at https://aistudio.google.com/docs/models/gemini-3.5-flash-lite.
- **Temperature 0 is sent but has no effect.** Google's docs say this model ignores `temperature`. Repeated requests stay stable because of our checks and rules, not because of this setting.
- **Google is asked not to store the request** (`store: false`). This does not change how Google may use the content. See "Data use".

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
- The log is sent to the model as data, apart from our instructions. Text that gives orders becomes an entry to review.
- Code checks every answer from the model (`lib/handover/prose-check.ts`):
  - A wrong field, topic, or status rejects the whole answer, and we ask once more.
  - An excerpt must be in the log word for word. If not, the entry is dropped with a warning.
  - Rooms, locations, names, and times that are not in the excerpt are removed. Removed rooms and locations are flagged.
  - Numbers in the summary must be in the excerpt. If not, or if the summary uses a non-Latin alphabet such as Chinese, the original text is shown with a flag. The code does not notice a summary in another language with Latin letters, such as Indonesian.
  - If some log text is not used, a second read asks the model about each unused passage. This costs one more call for most logs.
  - Most log text that is still not used is quoted in a warning. It often lists harmless greetings. Very short pieces, titles without a number, and text from a later night are not quoted.
- If the first read fails twice, the response is 503 with no items. If only the second read fails, the handover is returned, the unused text is in the warning, and the answer is not cached.
- `action` is a fixed suggestion for each topic, not a logged fact.
- `flags` lists what is missing, unclear, or conflicting.
- Long quoted text inside an entry is not repeated and cannot affect topic or priority.

What the checks cannot catch: a summary with the right numbers but a wrong meaning, or a wrong topic or status. The original text is always in `sources`, and "still open" words in the text keep an entry open, but only in English.

## Cache

The reader keeps the last 50 answers in memory, by a hash of the log text, model, and prompt. Limits on Vercel:

- Each server instance has its own cache. It is empty after a deploy or a cold start.
- Two requests can reach different instances, so the same log can be read twice, with slightly different wording or, rarely, a different entry.
- It saves time and cost. It does not guarantee the same answer.
- Guest text stays in memory until the instance stops.

A shared store such as Redis would fix the first three points, but needs rules for keeping guest data.

## Browser page

- The page uses the sample data and calls the same `POST /handover`. It lets the manager choose any morning from 26 to 30 May. The default is 30 May. It has no upload for other data.
- Every choice or retry clears the old result first. An answer is shown only if it belongs to the latest request and to the selected morning.
- Log text is inserted as plain text by React. No raw HTML is used.
- Long warnings are collapsed to their first sentence, and the full text can be opened. Short warnings are listed first.

## Public endpoint and quota

The endpoint has no login, so that reviewers can test it. This is a known risk: anyone with the URL can use our Gemini quota. If the quota is used up, new logs return 503 until it recovers. Text that is already in the cache still works.

What limits the risk today: a request may have at most 1 MB, 2,000 events, and 20,000 characters of free text. Larger requests return 413 before the model is called. There is no limit on the number of requests.

Before real use: a key for each hotel, a rate limit, and a spending limit at Google.

## Data use

Google's pricing page says that free-tier content is used to improve its products, and paid-tier content is not (checked on 30 December 2026 at https://aistudio.google.com/docs/pricing). We use only sample and made-up data. Real guest data would need the paid tier and a check of the full terms, which we have not done.

## Logs

One JSON line per request: request ID, hotel, morning, entry counts, model time, attempts, warning codes, and the topic, state, priority, and source IDs of each item. Errors have a reason such as `model_timeout`. Guest text and keys are not logged. The request ID is also in the `x-request-id` header.

## What we skipped, and why

- **Login and request rate limit.** Reviewers must be able to test the endpoint. There is only a size limit.
- **Shared cache.** The in-memory cache was enough for this test. A shared one needs rules for keeping guest data.
- **Upload on the page.** The page shows only the sample data. Other data can be sent to the API.
- **Other mornings on the page.** It offers the five mornings in the sample data, 26 to 30 May. The API accepts other dates.
- **Alerts.** A failed handover is logged, but nobody is told.
- **Three unclear points have no flag.** On 26 May, `evt_0001` calls the check-in for 204 "smooth" although the passport was not scanned. On 27 May, no entry says if the passports for 205 and 309 were scanned. On 28 May, staff say 205 was empty "for a day or two", but the check-in was only the night before. They are listed in `docs/expected-results.md`.
- **Some tests.** We did not test on a real phone, in Safari or Firefox, or with a screen reader. We checked phone widths in desktop Chrome only. We also did not test a log close to the 20,000 character limit with the real model.

## Where AI helped, and one claim we verified

Claude Code wrote most of the code, tests, and docs. Dian gave the direction and reviewed the results. Dian also used a separate AI chat to understand the brief, plan the work, write prompts, and review results. The room 312 correction to the expected results came from that review.

**The claim:** Claude assumed that one more prompt rule was enough to stop Gemini from skipping issues.

**The check:** `npm run check:live` compares real Gemini runs with `docs/expected-results.md`.

**The result:** the claim was wrong. The first 6 runs after the rule matched, but in a later round only 2 of 6 did. Three runs missed the coffee machine, and one missed room 205, an `act` item.

**The fix:** a second read of the log text that was not used (commit `b159618`). Its first version matched 5 of 6 runs. After we made the model answer for every unused passage, two rounds matched 6 of 6.

Dian also ran `npm run check:live` on 30 December 2026 at 11:33 WIB. All 10 tests passed, including 6 of 6 sample runs.

## Checks with the real model

`npm run check:live` reads the sample log 3 times for 29 May and 3 times for 30 May, without the cache, and compares every item with `docs/expected-results.md`. `LIVE_MORNINGS` can choose other mornings.

What happened in session 1, in order (each round is 6 runs):

1. 5 of 6 matched. One run missed the coffee machine. We added a prompt rule: issues can appear next to greetings and sign-offs.
2. 6 of 6 matched.
3. After a wording change, 2 runs matched and 4 hit Google's rate limit (429), so there was nothing to compare. We added a short wait before the retry.
4. Only 2 of 6 matched. Three runs missed the coffee machine and one missed room 205, an `act` item. The prompt alone was not reliable, so we added a second read of the unused text.
5. 5 of 6 matched. The second read could still skip a passage. Now the model must answer for every unused passage, and code checks that it did.
6. 6 of 6 matched.
7. 6 of 6 matched, with the final code. In two runs the second read recovered issues that the first read had skipped.

The expected results were not changed during this work.

`tests/live/second-read.live.ts` removes room 205 and the coffee machine from the first answer on purpose. The real model found both every time it answered. Some calls in our test runs hit the rate limit.

A second live check uses a made-up log in Indonesian and English with an instruction inside. The instruction was not followed.

These are small samples. The model can still miss an entry. The API key also has a low rate limit, which would not be enough for many hotels.

### Session 2: all five mornings

On 30 December 2026 we ran the real model without the cache, with 45 seconds between rounds. All 7 runs matched the reviewed lists.

| Morning | Items | Runs matched |
|---|---|---|
| 26 May | 5 | 1 of 1 |
| 27 May | 8 | 1 of 1 |
| 28 May | 11 | 3 of 3 |
| 29 May | 13 | 1 of 1 |
| 30 May | 19 | 1 of 1 |

The live page and API also gave the reviewed items for all five mornings.

The new tests found problems that we fixed in the code, not in the expected results:

- On 26 and 27 May, the "unused log text" warning quoted the log from the later night. Now text from a later night is never quoted.
- Three kinds of unclear information had no flag: a guest moved "for the night", "in the morning" without a date, and missing check-in times.

### Comparison with a stronger model

On 30 December 2026, 11:48 WIB, we ran the sample check with two models at the same time: 6 runs each, no cache, 45 seconds between rounds.

| | `gemini-3.5-flash-lite` (current) | `gemini-3.6-flash` |
|---|---|---|
| Runs that matched | 6 | 0 |
| Runs with a wrong answer | 0 | 1 |
| Runs with no answer | 0 | 5 |
| Issues missing after the first read | 0 | 1 |
| Recovered by the second read | 0 | 0 (it timed out) |
| Average model time, answered runs | 9.7 s | 79 s (1 run) |
| 429 / 503 / timeout errors | 0 / 1 / 0 | 0 / 0 / 13 |

- In the wrong run, room 208 was missing. The model had returned it, but had not copied the Chinese text word for word, so our check dropped it. The warning quoted the text.
- We first tried `gemini-3.8-flash`, the newest stable Flash model. It gave no answer in 6 small test calls: one "high demand" error, and the others got no reply before we stopped them.
- Our limit is 20 seconds for each call. With more time, `gemini-3.6-flash` might do better. We did not test that.
- Price per 1 million tokens, input / output, from Google's docs: `gemini-3.5-flash-lite` $0.30 / $2.50. `gemini-3.6-flash` $0.75 / $3.75, and $1.50 / $7.50 from 1 January 2027.

We keep `gemini-3.5-flash-lite`. This is a small sample at one busy moment. It shows that the stronger model was too slow for us that day, not that it reads worse.

## Limits on unseen input

- Very short log text can be lost. If the first read skips a piece with fewer than 8 letters or digits, such as "Fire!", or a title without a number, such as "# Lift is broken", it is not sent to the second read and not shown in the warning. For Chinese, Japanese, and Korean, the limit is fewer than 3 characters.
- Topics of structured events come from English keywords. Other wording or languages become "Other": still shown, but not joined.
- Priority comes from a fixed table per topic, plus a few urgent words such as "fire". The table is our judgment.
- "Tomorrow" is only detected in English for structured events.
- If a room changes guests and a later entry has no guest name, it may join the earlier guest's open issue.
- Timezones must be UTC offsets such as `+08:00`. Names such as `Asia/Singapore` are rejected.
- Times in words are only understood in the English "am/pm" form. In our Indonesian test log, room 41 says "jam 11 malam". Gemini wrote "11 PM", which our check reads as 23:00, but it reads the original only as the number 11. The two do not match, so the page shows the Indonesian text with a flag instead of an English summary. Nothing is lost, but the manager may need a translation.

## Hours 3 to 6

Most valuable first:

1. A key for each hotel, a request rate limit, and a spending limit. Today anyone can use up the quota and stop new handovers.
2. Alerts for failed handovers, because the service runs unattended.
3. More unseen logs in other languages, with reviewed results, including times in words such as "jam 11 malam".
4. A shared cache, with rules for how long guest data is kept.

Before any real guest data is used: move to the paid tier and check Google's full terms. See "Data use".

## One surprise

I was surprised that the AI did not give the same result every time, even for a short log. During testing, room 205 was missing from one run, although another run with the same log had it. In other runs, the AI skipped the coffee machine. We added a second read, and both are now in the live handover. The AI can still make mistakes, so the page also shows most log text that was not used.
