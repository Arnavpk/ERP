// Views for the meeting-room admin pages (requests, availability, history).
import { prisma } from "../../lib/prisma.js";
import { requirePermission } from "../../lib/auth.js";
import { redirect } from "../../lib/http-errors.js";
import { getRooms, serializeRoom } from "../../lib/boardroom.js";
import { BOOKING_STATUS_LABEL } from "@oms/shared/constants.js";
import { addDaysISO, dbDateToISO, isValidISODate, isoToDbDate, startOfWeekISO, todayISO } from "@oms/shared/dates.js";
import { param, PAGE_SIZE, pageFromParams } from "@oms/shared/format.js";

/** The admin views' guard plus what the shared header needs: the office's rooms and the pending count. */
async function shell() {
  const user = await requirePermission("meeting_rooms.approve", "meeting_rooms.manage");
  const rooms = (await getRooms(user.officeId)).map(serializeRoom);
  const pendingCount = await prisma.meetingRoomBooking.count({ where: { officeId: user.officeId, status: "PENDING" } });
  return { user, rooms, pendingCount };
}

export default {
  "/boardroom": async ({ sp }) => {
    // Old tab links (?tab=calendar|all|availability) keep working.
    const tab = sp?.tab;
    const { user, rooms, pendingCount } = await shell();
    if (tab === "calendar") redirect("/boardroom/availability");
    if (tab === "all") redirect("/boardroom/history");
    if (tab === "availability") redirect("/meeting-rooms");
    const roomId = Number(param(sp, "room")) || undefined;
    const pending = await prisma.meetingRoomBooking.findMany({
      where: { officeId: user.officeId, status: "PENDING", ...(roomId ? { roomId } : {}) },
      include: { user: { select: { name: true, department: true } }, room: true, requestedAmenities: { include: { amenity: true } } },
      orderBy: [{ date: "asc" }, { startMinute: "asc" }],
    });
    const dates = [...new Set(pending.map((p) => dbDateToISO(p.date)))];
    const approved = dates.length
      ? await prisma.meetingRoomBooking.findMany({ where: { officeId: user.officeId, status: "APPROVED", date: { in: dates.map(isoToDbDate) } }, select: { roomId: true, date: true, startMinute: true, endMinute: true, title: true } })
      : [];
    return { rooms, pendingCount, pending, approved };
  },

  "/boardroom/availability": async ({ sp }) => {
    const { user, rooms, pendingCount } = await shell();
    if (!rooms.length) return { rooms, pendingCount, bookings: [] };
    const today = todayISO();
    const room = rooms.find((r) => r.id === Number(param(sp, "room"))) || rooms.find((r) => r.isActive) || rooms[0];
    const weekParam = param(sp, "week");
    const weekStart = startOfWeekISO(isValidISODate(weekParam) ? weekParam : today);
    const bookings = await prisma.meetingRoomBooking.findMany({
      where: { officeId: user.officeId, roomId: room.id, status: { in: ["APPROVED", "PENDING"] }, date: { gte: isoToDbDate(weekStart), lte: isoToDbDate(addDaysISO(weekStart, 6)) } },
      include: { user: { select: { name: true } } },
      orderBy: [{ date: "asc" }, { startMinute: "asc" }],
    });
    return { rooms, pendingCount, bookings };
  },

  "/boardroom/history": async ({ sp }) => {
    const { user, rooms, pendingCount } = await shell();
    const today = todayISO();
    const roomId = Number(param(sp, "room")) || undefined;
    const status = param(sp, "status");
    const when = param(sp, "when") || "all";
    const q = param(sp, "q").trim();
    const from = param(sp, "from");
    const to = param(sp, "to");
    const page = pageFromParams(sp);
    const where = {
      officeId: user.officeId,
      ...(roomId ? { roomId } : {}),
      ...(BOOKING_STATUS_LABEL[status] ? { status } : {}),
      ...(when === "upcoming" ? { date: { gte: isoToDbDate(today) } } : when === "past" ? { date: { lt: isoToDbDate(today) } } : {}),
      ...(isValidISODate(from) || isValidISODate(to) ? { date: { ...(isValidISODate(from) ? { gte: isoToDbDate(from) } : {}), ...(isValidISODate(to) ? { lte: isoToDbDate(to) } : {}) } } : {}),
      ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { user: { name: { contains: q, mode: "insensitive" } } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.meetingRoomBooking.findMany({
        where,
        include: { user: { select: { name: true } }, room: true, approvals: { include: { actor: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 1 } },
        orderBy: when === "upcoming" ? [{ date: "asc" }, { startMinute: "asc" }] : [{ date: "desc" }, { startMinute: "desc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.meetingRoomBooking.count({ where }),
    ]);
    return { rooms, pendingCount, page, rows, total };
  },
};
