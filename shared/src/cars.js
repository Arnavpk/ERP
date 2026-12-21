// Pure car-booking helpers shared by the backend and the frontend (Travel, Phase 2).
import { dbDateToISO, formatDateOnly, formatDateTime, formatLongDay, timeRangeLabel } from "./dates.js";
import { isPastSlot } from "./boardroom.js";
import { driverTripMessage, employeeTripMessage, normalizePhone, whatsappLink } from "./whatsapp.js";

export const CAR_MAX_DAYS_AHEAD = 60;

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
