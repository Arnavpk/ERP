// Views for room configuration, booking a room and the employee's own requests.
import { prisma } from "../../lib/prisma.js";
import { requireOfficeAdmin, requirePermission } from "../../lib/auth.js";
import { getAmenities, getDaySlots, getRoom, getRooms, MAX_DAYS_AHEAD, recommendRooms } from "../../lib/boardroom.js";
import { BOOKING_STATUS_LABEL } from "@oms/shared/constants.js";
import { addDaysISO, isValidISODate, todayISO } from "@oms/shared/dates.js";
import { param, PAGE_SIZE, pageFromParams } from "@oms/shared/format.js";

const toMinute = (hhmm) => (/^\d{2}:\d{2}$/.test(hhmm || "") ? Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3)) : null);

export default {
  "/meeting-rooms": async () => {
    const user = await requireOfficeAdmin();
    const [rooms, amenities, upcoming] = await Promise.all([
      getRooms(user.officeId),
      getAmenities(user.officeId, { activeOnly: false }),
      prisma.meetingRoomBooking.groupBy({ by: ["roomId"], where: { officeId: user.officeId, status: { in: ["APPROVED", "PENDING"] }, date: { gte: new Date(new Date().toISOString().slice(0, 10)) } }, _count: { _all: true } }),
    ]);
    const upcomingBy = Object.fromEntries(upcoming.map((u) => [u.roomId, u._count._all]));
    return { rooms, amenities, upcomingBy };
  },

  "/boardroom/book": async ({ sp }) => {
    const user = await requirePermission("meeting_rooms.request");
    const today = todayISO();
    const maxDate = addDaysISO(today, MAX_DAYS_AHEAD);
    let date = param(sp, "date");
    if (!isValidISODate(date) || date < today || date > maxDate) date = today;
    const startTime = toMinute(param(sp, "start"));
    let endTime = toMinute(param(sp, "end"));
    if (startTime == null || endTime == null || endTime <= startTime) endTime = null;
    const attendees = Math.min(500, Math.max(1, Number.parseInt(param(sp, "attendees"), 10) || 2));
    const allAmenities = await getAmenities(user.officeId);
    // Facilities come as repeated ?amenity= (the finder form) or one ?amenities=1,3 (links).
    const rawAmenities = [sp.amenity, sp.amenities].flat().filter(Boolean).flatMap((v) => String(v).split(","));
    const amenityIds = [...new Set(rawAmenities.map(Number).filter((n) => allAmenities.some((a) => a.id === n)))];

    const rec = await recommendRooms(user.officeId, { date, startTime: endTime ? startTime : null, endTime, attendees, amenityIds });
    const fitting = [rec.recommended, ...rec.alternatives].filter(Boolean);
    const wanted = Number(param(sp, "room"));
    const selected = fitting.find((r) => r.id === wanted) || (wanted ? null : rec.recommended);
    const roomRecord = selected ? await getRoom(user.officeId, selected.id) : null;
    const daySlots = roomRecord ? await getDaySlots(roomRecord, date, user.id) : null;
    return { date, startTime, endTime, attendees, allAmenities, amenityIds, rec, selected, roomRecord, daySlots };
  },

  "/my-requests": async ({ sp }) => {
    const user = await requirePermission("meeting_rooms.request");
    const status = BOOKING_STATUS_LABEL[param(sp, "status")] ? param(sp, "status") : "";
    const page = pageFromParams(sp);

    // Always scoped to the signed-in user.
    const where = { userId: user.id, type: "MEETING", ...(status ? { status } : {}) };
    const [rows, total, counts] = await Promise.all([
      prisma.meetingRoomBooking.findMany({ where, include: { room: { select: { name: true } } }, orderBy: [{ date: "desc" }, { startMinute: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
      prisma.meetingRoomBooking.count({ where }),
      prisma.meetingRoomBooking.groupBy({ by: ["status"], where: { userId: user.id, type: "MEETING" }, _count: { _all: true } }),
    ]);
    const count = Object.fromEntries(counts.map((c) => [c.status, c._count._all]));
    const all = Object.values(count).reduce((a, b) => a + b, 0);
    return { status, page, rows, total, count, all };
  },
};
