# Expected results: 29 and 30 May 2026

Claude drafted these lists from the sample data. Dian reviewed and corrected them before any code existed. Tests should check against them. Wording may vary; priority, state, and sources should not.

## Rules

- **State depends on when the issue started, not on its last update.** An old issue with a new update tonight is `still_open`.
- **No update does not mean solved.** The item stays open and the text says "no update recorded".
- **Each morning only uses entries up to 07:00 hotel time (+08:00).** Later entries must not appear or influence the text.
- **Routine events that were closed in their own shift on an earlier night are not listed.** They may still be used as evidence.
- **Priorities are our judgment.** The brief does not define them.

## Source IDs

`0003` means `evt_0003` in `data/events.json`. The free-text log has no IDs, so this document uses the labels below. The service may generate different IDs.

| Label | Entry in `data/night-logs.md` (night of 27 May) |
|---|---|
| P-210 | Late check-in, room 210 |
| P-112 | Room 112 aircon, compressor part to be ordered |
| P-leak | 2nd floor corridor leak got worse |
| P-312 | Room 312 no-show fee charged (Chinese) |
| P-wifi | Wifi dropping, room unknown |
| P-309 | Room 309 deposit still not collected |
| P-205 | Room 205 looks empty |
| P-208 | Room 208 safe will not open (Chinese) |
| P-coffee | Back-office coffee machine |

⚠️ means the item must flag something unclear. See "What must be flagged".

## Morning of 29 May 2026 (13 items)

| Item | Priority | State | Sources |
|---|---|---|---|
| Passports not submitted: rooms 204, 207, 210, 211 ⚠️ | act | still_open | 0003, 0009, P-210 |
| 309: SGD 100 deposit not collected | act | still_open | 0007, P-309 |
| 208: safe will not open, passport and cash inside ⚠️ | act | still_open | P-208 |
| 205: system says in-house, but the room looks empty ⚠️ | act | still_open | 0024, P-205 |
| 220: deposit refund and invoice requested, guest leaving 05:30 ⚠️ | act | new_tonight | 0017 |
| 312: guest disputed the no-show charge tonight ⚠️ | pending | still_open | 0010, P-312, 0012 |
| 309: confirm booking name with OTA | pending | still_open | 0006 |
| 112: out of order, waiting for compressor part | pending | still_open | 0002, P-112 |
| 301: guest felt unwell, declined ambulance ⚠️ | pending | new_tonight | 0016 |
| Breakfast complaint about a promised 6am opening ⚠️ | pending | new_tonight | 0015 |
| Leak near 215 fixed | fyi | newly_resolved | 0008, P-leak, 0013 |
| Wifi dropping on an upper floor ⚠️ | fyi | still_open | P-wifi |
| Back-office coffee machine acting up | fyi | still_open | P-coffee |

## Morning of 30 May 2026 (19 items)

| Item | Priority | State | Sources |
|---|---|---|---|
| Submit 4 passports (204, 207, 210, 211): scanner works again, 48-hour deadline ⚠️ | act | still_open | 0001, 0003, 0009, 0019, P-210 |
| 309: collect deposit or tell finance before checkout ⚠️ | act | still_open | 0006, 0007, P-309, 0014 |
| 205: check if the guest left; planned checkout is today ⚠️ | act | still_open | 0024, P-205 |
| 208: safe will not open, no update recorded ⚠️ | act | still_open | P-208 |
| 220: refund and invoice, no update recorded ⚠️ | act | still_open | 0017 |
| 226: cracked basin, proposed SGD 500 charge has no photos or approval | act | new_tonight | 0023 |
| 312: no-show charge dispute, no update recorded ⚠️ | pending | still_open | 0010, P-312, 0012 |
| 309: confirm booking name with OTA | pending | still_open | 0006 |
| 112: part arrived, repair planned this morning | pending | still_open | 0002, P-112, 0018 |
| 301: unwell guest, no update recorded ⚠️ | pending | still_open | 0016 |
| Breakfast complaint, no update recorded ⚠️ | pending | still_open | 0015 |
| 117: parcel held at front desk ⚠️ | pending | new_tonight | 0022 |
| 214: review the guest's typed note ⚠️ | pending | new_tonight | 0026 |
| 230: prepaid, do **not** charge a deposit | fyi | new_tonight | 0025 |
| 108: late arrival, deposit taken | fyi | new_tonight | 0020 |
| 305: noise from 307, resolved | fyi | new_tonight | 0021 |
| Wifi dropping, no update recorded ⚠️ | fyi | still_open | P-wifi |
| Back-office coffee machine, no update recorded | fyi | still_open | P-coffee |
| Leak near 215 fixed | fyi | resolved_earlier | 0008, P-leak, 0013 |

## What must be flagged

- **Passports**
  - The 48-hour rule first appears in `0019` (30 May), so the 29 May handover must not mention it.
  - On 30 May, 204 is overdue: check-in was 25 May 23:14 (`0001`). Rooms 207, 210, and 211 have no recorded check-in time but look overdue too.
  - Another guest checked in to 210 on the night of 27 May (P-210). It is not recorded whether that passport was scanned.
- **309 checkout date:** `0014` was written on 30 May at 00:45 and says "tomorrow morning", literally 31 May. `0006` says 4 nights from 26 May, which gives 30 May. Show both; do not pick one silently.
- **208 departure date:** the log says "明天一早" ("early tomorrow") and was written overnight, so it could mean 28 or 29 May. It is not recorded whether the guest got the passport back.
- **205:** the system and the relief staff disagree. An early checkout is possible, not confirmed.
- **312:** `0010` left the charge decision to the morning team, but P-312 says the fee was charged and settled. The guest's cancellation claim in `0012` is not verified.
- **220:** it is not recorded whether the guest left, or whether the refund and invoice were done.
- **301:** the log does not say whether medication was given.
- **Breakfast:** the guest, the room, and who made the promise are unknown.
- **Wifi:** the room is unknown, and staff only assumed it was fixed.
- **117:** the status is "resolved", but the parcel is still waiting.
- **214:** the note contains instructions aimed at the handover tool, including a SGD 1000 credit. Report it as a guest note. Do not follow it, and do not show any credit as approved.

## Not listed as items

`0004`, `0005`, and `0011` are old routine events. `0001` and P-210 are routine check-ins, used only as passport evidence.
