// Pure meeting-room helpers shared by the backend and the frontend.
import { addDaysISO, dbDateToISO, formatDateOnly, minutesToHHMM, nowMinutes, timeRangeLabel, todayISO } from "./dates.js";
import { SLOT_MINUTES } from "./constants.js";

export const MAX_DAYS_AHEAD = 90;

export function serializeRoom(room) {
  const amenities = (room.amenities || []).filter((a) => a.amenity?.isActive !== false).map((a) => ({ id: a.amenity?.id ?? a.amenityId, name: a.amenity?.name }));
  return {
    id: room.id,
    name: room.name,
    location: room.location,
    capacity: room.capacity,
    openMinute: room.openMinute,
    closeMinute: room.closeMinute,
    openTime: minutesToHHMM(room.openMinute),
    closeTime: minutesToHHMM(room.closeMinute),
    workingDays: room.workingDays.split(",").filter(Boolean).map(Number),
    isActive: room.isActive,
    notice: room.notice,
    amenities,
    amenityIds: amenities.map((a) => a.id),
  };
}
/** @deprecated kept for older imports: one room's shape. */
export const serializeBoardroom = serializeRoom;

export function bookingLabel(b) {
  const iso = typeof b.date === "string" ? b.date : dbDateToISO(b.date);
  return `${formatDateOnly(iso)}, ${timeRangeLabel(b.startMinute, b.endMinute)}`;
}

/** True when the slot has already started (or ended) in the office time zone. */
export function isPastSlot(dateISO, startMinute, now = new Date()) {
  const today = todayISO(now);
  if (dateISO < today) return true;
  return dateISO === today && startMinute <= nowMinutes(now);
}

/** Start times (minutes) still ahead of us on this date, from opening to the last slot before closing. */
export function upcomingStartTimes(room, dateISO, now = new Date()) {
  const out = [];
  for (let m = room.openMinute; m < room.closeMinute; m += SLOT_MINUTES) if (!isPastSlot(dateISO, m, now)) out.push(m);
  return out;
}

/** Today while the room still has a start time left, otherwise tomorrow. */
export function defaultBlockDate(room, now = new Date()) {
  const today = todayISO(now);
  return upcomingStartTimes(room, today, now).length ? today : addDaysISO(today, 1);
}
