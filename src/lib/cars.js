import "server-only";
import { UserError } from "./action";
import { addDaysISO, dbDateToISO, formatDateOnly, formatDateTime, formatLongDay, isoToDbDate, timeRangeLabel, todayISO } from "./dates";
import { isPastSlot } from "./boardroom";
import { driverTripMessage, employeeTripMessage, normalizePhone, whatsappLink } from "./whatsapp";

export const CAR_MAX_DAYS_AHEAD = 60;
export const CAR_TX = { isolationLevel: "ReadCommitted", timeout: 15000, maxWait: 10000 };

/** Request rules for employees: future time, within the booking window. */
export function assertCarRequestRules({ date, startTime }) {
  if (date > addDaysISO(todayISO(), CAR_MAX_DAYS_AHEAD)) throw new UserError(`Cars can be requested up to ${CAR_MAX_DAYS_AHEAD} days ahead.`);
  if (isPastSlot(date, startTime)) throw new UserError("Pickup time has already passed. Choose a later time.");
}

/**
 * Lock the car row (first statement of the transaction) so two admins can never assign the same car
 * to overlapping trips at the same moment. Returns null if the car isn't in this office.
 */
export async function lockCar(tx, carId, officeId) {
  const rows = await tx.$queryRaw`SELECT id FROM "Car" WHERE id = ${carId} AND "officeId" = ${officeId} FOR UPDATE`;
  return rows.length ? rows[0] : null;
}

/** An ASSIGNED trip of this car that overlaps the given window. */
export async function findCarConflict(db, { carId, date, startMinute, endMinute, excludeId }) {
  return db.carRequest.findFirst({
    where: {
      carId,
      status: "ASSIGNED",
      date: isoToDbDate(date),
      startMinute: { lt: endMinute },
      endMinute: { gt: startMinute },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    include: { user: { select: { name: true } } },
  });
}

/** For the assign dialog: every active car with whether it can take this trip. */
export function carOptionsFor(request, cars, assignedTrips) {
  return cars.map((c) => {
    const clash = assignedTrips.find(
      (t) => t.carId === c.id && t.id !== request.id && t.date === request.date && t.startMinute < request.endMinute && t.endMinute > request.startMinute
    );
    let reason = null;
    if (c.status !== "ACTIVE") reason = c.status === "UNDER_MAINTENANCE" ? "Under maintenance" : "Retired";
    else if (clash) reason = `Busy ${timeRangeLabel(clash.startMinute, clash.endMinute)} (${clash.userName})`;
    else if (c.seats < request.passengers) reason = `Only ${c.seats} seats`;
    return {
      id: c.id,
      label: `${c.name} · ${c.registrationNumber}`,
      seats: c.seats,
      available: !reason,
      reason,
      defaultDriverName: c.defaultDriverName || "",
      defaultDriverPhone: c.defaultDriverPhone || "",
    };
  });
}

export function serializeCarRequest(r, officeName) {
  const date = dbDateToISO(r.date);
  const base = {
    id: r.id,
    date,
    dateLabel: formatDateOnly(date),
    longDate: formatLongDay(date),
    startMinute: r.startMinute,
    endMinute: r.endMinute,
    timeLabel: timeRangeLabel(r.startMinute, r.endMinute),
    pickupLocation: r.pickupLocation,
    dropLocation: r.dropLocation,
    passengers: r.passengers,
    purpose: r.purpose,
    notes: r.notes,
    status: r.status,
    carId: r.carId,
    carName: r.car?.name || null,
    registrationNumber: r.car?.registrationNumber || null,
    carColor: r.car?.color || null,
    driverName: r.driverName,
    driverPhone: r.driverPhone,
    adminNote: r.adminNote,
    rejectionReason: r.rejectionReason,
    cancellationReason: r.cancellationReason,
    whatsappSentAt: r.whatsappSentAt ? formatDateTime(r.whatsappSentAt) : null,
    createdAt: formatDateTime(r.createdAt),
    userName: r.user?.name,
    userPhone: r.user?.phone || null,
    userDepartment: r.user?.department || null,
    past: isPastSlot(date, r.endMinute),
  };
  // WhatsApp links are only built for the admin views (which load the requester).
  if (r.status === "ASSIGNED" && r.car && r.user) {
    const msg = { ...base, employeeName: base.userName, employeePhone: base.userPhone, officeName };
    base.whatsappUrl = whatsappLink(base.userPhone, employeeTripMessage({ ...msg, dateLabel: base.longDate }));
    base.driverWhatsappUrl = base.driverPhone ? whatsappLink(base.driverPhone, driverTripMessage({ ...msg, dateLabel: base.longDate })) : null;
    base.userPhoneValid = !!normalizePhone(base.userPhone);
  }
  return base;
}
