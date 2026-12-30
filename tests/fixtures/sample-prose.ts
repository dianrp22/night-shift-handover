import type { RawEntry, RawNight } from "@/lib/handover/prose-reader";

const base = { time: null, location: null, guest: null, tomorrowPhrase: null };

/** Hand-made: what the model should return for data/night-logs.md. Keys match docs/expected-results.md. */
export const SAMPLE_PROSE: Record<string, RawEntry> = {
  "P-210": { ...base, time: "01:00", topic: "check_in", rooms: ["210"], status: "resolved",
    excerpt: "One late check-in around 1am, gentleman in 210, all fine, deposit taken.",
    summary: "Late check-in around 1am, all fine, deposit taken." },
  "P-112": { ...base, topic: "aircon", rooms: ["112"], status: "unresolved",
    excerpt: "Room 112 aircon — maintenance finally came to look at it tonight. Bad news, he says it's the compressor and the part needs to be ordered in, will take a few days. So 112 stays out of order for now. The guest who was originally in there is fine, still in 115.",
    summary: "Maintenance says it is the compressor. The part must be ordered and will take a few days. Room stays out of order. The original guest is still in 115." },
  "P-leak": { ...base, topic: "leak", rooms: [], location: "2nd floor corridor near 215", status: "unresolved",
    excerpt: "The leak in the 2nd floor corridor (near 215) got worse tonight — there was a steady drip and the carpet was getting soaked, so I put a bucket down and moved the wet floor sign. I tried the maintenance line and the building management emergency number, eventually got through to building management who said they'd send someone but no one came before I left. Still not fixed.",
    summary: "The leak got worse and soaked the carpet. Building management said they would send someone, but no one came. Still not fixed." },
  "P-312": { ...base, topic: "no_show", rooms: ["312"], status: "resolved",
    excerpt: "312 那个 no-show（昨晚的 guaranteed booking）— 我已经按 booking terms 帮他收了一晚的费用了，这件事 settle 了。",
    summary: "Staff charged one night under the booking terms and called it settled." },
  "P-wifi": { ...base, time: "03:00", topic: "wifi", rooms: [], status: "assumed_resolved",
    excerpt: "Someone called down from one of the upper floor rooms around 3am complaining the wifi kept dropping. I couldn't catch which room it was and the line cut off, they said they'd come back down if it was still bad but they never did, so I assume it sorted itself out.",
    summary: "A guest on an upper floor said the wifi kept dropping. The room is not known. Staff assumed it sorted itself out." },
  "P-309": { ...base, topic: "deposit", rooms: ["309"], status: "unresolved",
    excerpt: "309 — the guy with the deposit issue from Tuesday is still not settled, he came in very late and I didn't want to chase him at 2am. Still no deposit on file.",
    summary: "The deposit issue is still not settled. Still no deposit on file." },
  "P-205": { ...base, topic: "occupancy", rooms: ["205"], guest: "Mr Chen", status: "unresolved",
    excerpt: "Did my rounds on the 2nd floor and noticed 205 had the door ajar, bed clearly not slept in, no luggage anywhere in the room. The system still shows Mr Chen in 205 as in-house, but it looks like nobody's been in there for a day or two.",
    summary: "Door ajar, bed not slept in, no luggage. The system still shows Mr Chen as in-house." },
  "P-208": { ...base, topic: "safe", rooms: ["208"], status: "unresolved", tomorrowPhrase: "明天一早",
    excerpt: "208 房的客人刚才下来说房间的保险箱打不开了，他的护照和一些现金锁在里面，明天一早要退房赶飞机。试过重设密码也不行，要尽快找维修或保险箱公司来开，不然他走不了。",
    summary: "The room safe will not open. The guest's passport and some cash are inside, and the guest has a flight to catch. Resetting the code did not work." },
  "P-coffee": { ...base, topic: "staff_equipment", rooms: [], location: "back office", status: "unresolved",
    excerpt: "Coffee machine in the back is acting up too but that's a daytime problem.",
    summary: "The coffee machine in the back is acting up." },
};

export const SAMPLE_NIGHTS: RawNight[] = [
  {
    heading: "Night of Wed 27 May → morning Thu 28 May (relief cover — system was down)",
    morningDay: 28,
    morningMonth: 5,
    morningYear: null,
    weekday: 4,
    entries: Object.values(SAMPLE_PROSE),
  },
];
