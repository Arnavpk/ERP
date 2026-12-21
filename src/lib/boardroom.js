import "server-only";
import { prisma } from "./prisma";
import { UserError } from "./action";
import { SLOT_MINUTES } from "./constants";
import { rankRooms } from "./room-recommend.mjs";
import { addDaysISO, dbDateToISO, formatDateOnly, isoToDbDate, minutesToHHMM, nowMinutes, timeRangeLabel, todayISO, weekdayOfISO } from "./dates";

export const MAX_DAYS_AHEAD = 90;

/**
 * Transaction options for anything that checks-then-writes bookings.
 * READ COMMITTED + taking the boardroom lock as the FIRST statement guarantees every
 * read after the lock sees the latest committed bookings (a REPEATABLE READ snapshot
 * taken before the lock was granted would be stale).
 */
export const BOOKING_TX = { isolationLevel: "ReadCommitted", timeout: 15000, maxWait: 10000 };

const roomInclude = { amenities: { include: { amenity: true } } };

/** All meeting rooms of one office (active first, then by capacity). */
export async function getRooms(officeId, { activeOnly = false, db = prisma } = {}) {
  if (!officeId) throw new Error("getRooms requires an officeId");
  return db.meetingRoom.findMany({ where: { officeId, ...(activeOnly ? { isActive: true } : {}) }, include: roomInclude, orderBy: [{ isActive: "desc" }, { capacity: "asc" }, { name: "asc" }] });
}

/** One room, only if it belongs to this office. */
export async function getRoom(officeId, roomId, db = prisma) {
  const id = Number(roomId);
  if (!officeId || !Number.isInteger(id) || id <= 0) return null;
  return db.meetingRoom.findFirst({ where: { id, officeId }, include: roomInclude });
}

/** Active amenities (facilities) an office has defined. */
export async function getAmenities(officeId, { activeOnly = true } = {}) {
  return prisma.amenity.findMany({ where: { officeId, ...(activeOnly ? { isActive: true } : {}) }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
}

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
export function isPastSlot(dateISO, startMinute) {
  const today = todayISO();
  if (dateISO < today) return true;
  return dateISO === today && startMinute <= nowMinutes();
}

/** Rules an employee request must satisfy (working day, opening hours, not past, capacity, slot grid). */
export function assertRequestRules(room, { date, startTime, endTime, attendees }) {
  const r = serializeRoom(room);
  if (!r.isActive) throw new UserError(r.notice ? `${r.name} is not accepting requests: ${r.notice}` : `${r.name} is not accepting booking requests right now.`);
  if (date > addDaysISO(todayISO(), MAX_DAYS_AHEAD)) throw new UserError(`Bookings can be requested up to ${MAX_DAYS_AHEAD} days ahead.`);
  if (!r.workingDays.includes(weekdayOfISO(date))) throw new UserError(`${r.name} is closed on this day.`);
  if (startTime % SLOT_MINUTES || endTime % SLOT_MINUTES) throw new UserError(`Times must be in ${SLOT_MINUTES}-minute steps.`);
  if (startTime < r.openMinute || endTime > r.closeMinute) {
    throw new UserError(`${r.name} is available between ${timeRangeLabel(r.openMinute, r.closeMinute)}.`);
  }
  if (isPastSlot(date, startTime)) throw new UserError("You cannot book a time that has already passed.");
  if (attendees != null && attendees > r.capacity) throw new UserError(`${r.name} seats at most ${r.capacity} people.`);
}

/** Approved bookings (including admin blocks) that overlap [start, end) on the date. */
export async function findApprovedOverlap(db, { roomId, date, startTime, endTime, excludeId }) {
  return db.meetingRoomBooking.findFirst({
    where: {
      roomId,
      date: isoToDbDate(date),
      status: "APPROVED",
      startMinute: { lt: endTime },
      endMinute: { gt: startTime },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
  });
}

/**
 * Serialise all approvals/blocks for a boardroom: row lock on the boardroom record
 * so two admins (or two clicks) can never approve overlapping requests at the same time.
 * Must be the first statement of the transaction.
 */
export async function lockRoom(tx, roomId) {
  await tx.$queryRaw`SELECT id FROM "MeetingRoom" WHERE id = ${roomId} FOR UPDATE`;
}

/** Day view data for the booking page: every slot between opening and closing with its state. */
export async function getDaySlots(room, dateISO, userId) {
  const bookings = await prisma.meetingRoomBooking.findMany({
    where: { roomId: room.id, date: isoToDbDate(dateISO), status: { in: ["APPROVED", "PENDING"] } },
    select: { id: true, status: true, type: true, startMinute: true, endMinute: true, userId: true, title: true },
    orderBy: { startMinute: "asc" },
  });
  const r = serializeRoom(room);
  const closedDay = !r.workingDays.includes(weekdayOfISO(dateISO));
  const slots = [];
  for (let m = r.openMinute; m < r.closeMinute; m += SLOT_MINUTES) {
    const end = m + SLOT_MINUTES;
    const covering = bookings.filter((b) => b.startMinute < end && b.endMinute > m);
    const approved = covering.find((b) => b.status === "APPROVED");
    const mine = covering.find((b) => b.userId === userId && b.status === "PENDING");
    let state = "free";
    if (closedDay) state = "closed";
    else if (approved) state = approved.type === "BLOCKED" ? "blocked" : "booked";
    else if (isPastSlot(dateISO, m)) state = "past";
    else if (mine) state = "mine";
    else if (covering.some((b) => b.status === "PENDING")) state = "requested";
    slots.push({ minute: m, state });
  }
  return { slots, closedDay };
}

export const lockBoardroom = lockRoom;

/**
 * Room recommendation for a request: loads the office's rooms and the overlapping bookings,
 * then ranks them (lib/room-recommend.mjs). Time is optional.
 */
export async function recommendRooms(officeId, { date, startTime, endTime, attendees, amenityIds = [] }) {
  const [rooms, amenities] = await Promise.all([getRooms(officeId), getAmenities(officeId, { activeOnly: false })]);
  const hasTime = date && startTime != null && endTime != null && endTime > startTime;
  const overlapping = hasTime
    ? await prisma.meetingRoomBooking.findMany({ where: { officeId, date: isoToDbDate(date), status: { in: ["APPROVED", "PENDING"] }, startMinute: { lt: endTime }, endMinute: { gt: startTime } }, select: { roomId: true, status: true } })
    : [];
  const names = new Map(amenities.map((a) => [a.id, a.name]));
  const shaped = rooms.map(serializeRoom);
  const result = rankRooms(shaped, { attendees, amenityIds, weekday: date ? weekdayOfISO(date) : undefined, startMinute: hasTime ? startTime : undefined, endMinute: hasTime ? endTime : undefined }, {
    busy: new Set(overlapping.filter((b) => b.status === "APPROVED").map((b) => b.roomId)),
    pending: new Set(overlapping.filter((b) => b.status === "PENDING").map((b) => b.roomId)),
    amenityName: (id) => names.get(id) || "facility",
  });
  return { ...result, rooms: shaped };
}
