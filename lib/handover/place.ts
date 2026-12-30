/** A shared area, for example a corridor. Rooms are kept separately. */
export interface Area {
  label: string;
  name: string | null;
  floor: string | null;
  nearRoom: string | null;
}

export interface Place {
  rooms: string[];
  area: Area | null;
}

export type Match = "same" | "unsure" | "different";

const ROOM = String.raw`(?=[A-Z]?-?\d)[A-Z]?-?\d{1,5}[A-Z]?\b`;
const NEAR = new RegExp(String.raw`\b(?:near|outside|opposite|next to)\s+(?:rooms?\s+)?(${ROOM})`, "i");
const ROOM_LIST = new RegExp(String.raw`\brooms?\s+(${ROOM}(?:\s*(?:,\s*and|,|&|and)\s*${ROOM})*)`, "gi");
const FLOOR = /\b(\d{1,3})(?:st|nd|rd|th)\s+floor\b|\b(?:floor|level)\s+(\d{1,3})\b|\b(ground|top)\s+floor\b/i;
const AREAS: [string, RegExp][] = [
  ["corridor", /\b(corridor|hallway)\b/i],
  ["lobby", /\blobby\b/i],
  ["lift", /\b(lift|elevator)\b/i],
  ["stairs", /\b(stairs|stairwell|staircase)\b/i],
  ["pool", /\bpool\b/i],
  ["gym", /\bgym\b/i],
  ["kitchen", /\bkitchen\b/i],
  ["restaurant", /\brestaurant\b/i],
  ["car park", /\b(car ?park|parking)\b/i],
  ["laundry", /\blaundry\b/i],
  ["back office", /\b(back[- ]office|back room|the back)\b/i],
];

export function normalizeRoom(room: string): string {
  return room.trim().replace(/^rooms?\s+/i, "").toUpperCase();
}

export function parseArea(text: string): Area | null {
  const near = NEAR.exec(text);
  const floor = FLOOR.exec(text);
  const name = AREAS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
  if (!near && !name) return null;
  const nearRoom = near ? normalizeRoom(near[1]) : null;
  const floorName = floor ? (floor[1] ?? floor[2] ?? floor[3]).toLowerCase() : null;
  const label = [
    floorName && (/^\d/.test(floorName) ? `floor ${floorName}` : `${floorName} floor`),
    name,
    nearRoom && `near room ${nearRoom}`,
  ];
  return { label: label.filter(Boolean).join(" "), name, floor: floorName, nearRoom };
}

/** Uses the room field first, then an area or a room list in the text. */
export function placeOfEvent(room: string | null, text: string): Place {
  if (room) return { rooms: [normalizeRoom(room)], area: null };
  const area = parseArea(text);
  if (area) return { rooms: [], area };
  const rooms = [...text.matchAll(ROOM_LIST)].flatMap((match) =>
    match[1].split(/\s*(?:,\s*and\b|,|&|\band\b)\s*/i).filter(Boolean).map(normalizeRoom),
  );
  return { rooms: [...new Set(rooms)], area: null };
}

export function comparePlaces(a: Place, b: Place): Match {
  if (a.rooms.length && b.rooms.length) {
    return a.rooms.some((room) => b.rooms.includes(room)) ? "same" : "different";
  }
  if (a.area && b.area) return compareAreas(a.area, b.area);
  const [roomSide, areaSide] = a.rooms.length ? [a, b] : [b, a];
  if (roomSide.rooms.length && areaSide.area) {
    // "In room 5" and "outside room 5" may or may not be the same problem.
    return areaSide.area.nearRoom && roomSide.rooms.includes(areaSide.area.nearRoom) ? "unsure" : "different";
  }
  return "unsure"; // At least one entry has no place at all.
}

function compareAreas(a: Area, b: Area): Match {
  const conflict = (x: string | null, y: string | null) => x !== null && y !== null && x !== y;
  if (conflict(a.name, b.name) || conflict(a.floor, b.floor) || conflict(a.nearRoom, b.nearRoom)) return "different";
  if (a.nearRoom && b.nearRoom) return "same";
  // One side is less exact, such as "2nd floor corridor" with no room.
  return a.name === b.name && a.floor === b.floor && a.nearRoom === b.nearRoom ? "same" : "unsure";
}
