import { UserError } from "./action.js";
import { addDaysISO, isoToDbDate, todayISO } from "@oms/shared/dates.js";
import { isPastSlot } from "@oms/shared/boardroom.js";
import { CAR_MAX_DAYS_AHEAD } from "@oms/shared/cars.js";

export { CAR_MAX_DAYS_AHEAD, carOptionsFor, serializeCarRequest } from "@oms/shared/cars.js";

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
