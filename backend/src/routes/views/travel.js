// Views for car booking (Travel, Phase 2). While FEATURES.travel is off they redirect to /travel.
import { prisma } from "../../lib/prisma.js";
import { requireOfficeAdmin, requireOfficeMember } from "../../lib/auth.js";
import { redirect } from "../../lib/http-errors.js";
import { serializeCarRequest } from "../../lib/cars.js";
import { CAR_REQUEST_STATUS_LABEL, FEATURES } from "@oms/shared/constants.js";
import { dbDateToISO, isValidISODate, isoToDbDate, todayISO } from "@oms/shared/dates.js";
import { param, PAGE_SIZE, pageFromParams } from "@oms/shared/format.js";

const include = { car: true, user: { select: { name: true, phone: true, department: true } } };

/** Active cars + every assigned trip on the given dates, for the "which car is free" check. */
async function availabilityData(officeId, dates) {
  const [cars, trips] = await Promise.all([
    prisma.car.findMany({ where: { officeId, isActive: true }, orderBy: { name: "asc" } }),
    dates.length
      ? prisma.carRequest.findMany({
        where: { officeId, status: "ASSIGNED", date: { in: [...new Set(dates)].map(isoToDbDate) } },
        include: { user: { select: { name: true } } },
      })
      : [],
  ]);
  return {
    cars,
    trips: trips.map((t) => ({ id: t.id, carId: t.carId, date: dbDateToISO(t.date), startMinute: t.startMinute, endMinute: t.endMinute, userName: t.user.name })),
  };
}

async function pendingData(user) {
  const rows = await prisma.carRequest.findMany({
    where: { officeId: user.officeId, status: "PENDING" },
    include,
    orderBy: [{ date: "asc" }, { startMinute: "asc" }],
  });
  const requests = rows.map((r) => serializeCarRequest(r, user.office.name));
  const { cars, trips } = requests.length ? await availabilityData(user.officeId, requests.map((r) => r.date)) : { cars: [], trips: [] };
  return { requests, cars, trips };
}

async function tripsData(user, sp) {
  const officeId = user.officeId;
  const today = todayISO();
  const status = CAR_REQUEST_STATUS_LABEL[param(sp, "status")] ? param(sp, "status") : "";
  const when = param(sp, "when") || "upcoming";
  const q = param(sp, "q").trim();
  const from = param(sp, "from");
  const to = param(sp, "to");
  const page = pageFromParams(sp);

  const where = {
      officeId,
      status: status || (when === "upcoming" ? "ASSIGNED" : { not: "PENDING" }),
      ...(when === "upcoming" ? { date: { gte: isoToDbDate(today) } } : when === "past" ? { date: { lt: isoToDbDate(today) } } : {}),
      ...(isValidISODate(from) || isValidISODate(to)
          ? { date: { ...(isValidISODate(from) ? { gte: isoToDbDate(from) } : {}), ...(isValidISODate(to) ? { lte: isoToDbDate(to) } : {}) } }
          : {}),
      ...(q
          ? {
              OR: [
                  { user: { name: { contains: q, mode: "insensitive" } } },
                  { car: { name: { contains: q, mode: "insensitive" } } },
                  { car: { registrationNumber: { contains: q, mode: "insensitive" } } },
                  { driverName: { contains: q, mode: "insensitive" } },
                  { pickupLocation: { contains: q, mode: "insensitive" } },
                  { dropLocation: { contains: q, mode: "insensitive" } },
              ],
          }
          : {}),
  };
  const [rows, total] = await Promise.all([
      prisma.carRequest.findMany({
          where,
          include,
          orderBy: when === "past" ? [{ date: "desc" }, { startMinute: "desc" }] : [{ date: "asc" }, { startMinute: "asc" }],
          skip: (page - 1) * PAGE_SIZE,
          take: PAGE_SIZE,
      }),
      prisma.carRequest.count({ where }),
  ]);
  const trips = rows.map((r) => serializeCarRequest(r, user.office.name));
  const assigned = trips.filter((t) => t.status === "ASSIGNED");
  const avail = assigned.length ? await availabilityData(officeId, assigned.map((t) => t.date)) : { cars: [], trips: [] };
  return { page, total, trips, avail };
}

async function fleetData(user, sp) {
  const archived = param(sp, "show") === "archived";
  const today = todayISO();
  const cars = await prisma.car.findMany({
      where: { officeId: user.officeId, isActive: !archived },
      orderBy: { name: "asc" },
      include: {
          trips: {
              where: { status: "ASSIGNED", date: { gte: isoToDbDate(today) } },
              orderBy: [{ date: "asc" }, { startMinute: "asc" }],
              take: 1,
              include: { user: { select: { name: true } } },
          },
          _count: { select: { trips: { where: { status: "COMPLETED" } } } },
      },
  });
  return { cars };
}

export default {
  "/cars": async ({ sp }) => {
    if (!FEATURES.travel) redirect("/travel");
    const user = await requireOfficeAdmin();
    const tab = ["requests", "trips", "fleet"].includes(param(sp, "tab")) ? param(sp, "tab") : "requests";
    const officeId = user.officeId;
    const [pendingCount, upcomingCount, carCount] = await Promise.all([
      prisma.carRequest.count({ where: { officeId, status: "PENDING" } }),
      prisma.carRequest.count({ where: { officeId, status: "ASSIGNED" } }),
      prisma.car.count({ where: { officeId, isActive: true } }),
    ]);
    const data = tab === "requests" ? await pendingData(user) : tab === "trips" ? await tripsData(user, sp) : await fleetData(user, sp);
    return { tab, pendingCount, upcomingCount, carCount, ...data };
  },

  "/car-booking": async () => {
    if (!FEATURES.travel) redirect("/travel");
    const user = await requireOfficeMember();
    // Always scoped to the signed-in employee.
    const [me, rows] = await Promise.all([
      prisma.user.findUnique({ where: { id: user.id }, select: { phone: true } }),
      prisma.carRequest.findMany({ where: { userId: user.id }, include: { car: true }, orderBy: [{ date: "desc" }, { startMinute: "desc" }], take: 30 }),
    ]);
    return { me, requests: rows.map((r) => serializeCarRequest(r, user.office.name)) };
  },
};
