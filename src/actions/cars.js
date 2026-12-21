"use server";

import { revalidatePath } from "next/cache";
import { FEATURES } from "@/lib/constants";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parse, protectedAction, UserError } from "@/lib/action";
import { assignCarSchema, carReasonSchema, carRequestSchema, carSchema } from "@/lib/validation";
import { logActivity, notify, notifyAdmins } from "@/lib/notify";
import { assertCarRequestRules, CAR_TX, findCarConflict, lockCar, serializeCarRequest } from "@/lib/cars";
import { isPastSlot } from "@/lib/boardroom";
import { dbDateToISO, formatDateOnly, isoToDbDate, timeRangeLabel, todayISO } from "@/lib/dates";

// Travel Booking is switched off until Phase 2 (see FEATURES in lib/constants).
const travelAction = (fn, opts) =>
  protectedAction(async (...args) => {
    if (!FEATURES.travel) throw new UserError("Travel Booking is coming soon.");
    return fn(...args);
  }, opts);

const idSchema = z.coerce.number().int().positive();

function refresh() {
    revalidatePath("/", "layout"); // sidebar badge, dashboards, cars pages
}

function tripLabel(r) {
    const date = typeof r.date === "string" ? r.date : dbDateToISO(r.date);
    return `${formatDateOnly(date)}, ${timeRangeLabel(r.startMinute, r.endMinute)}`;
}

async function assertRegistrationFree(officeId, registrationNumber, exceptId) {
    const existing = await prisma.car.findFirst({ where: { officeId, registrationNumber: { equals: registrationNumber, mode: "insensitive" } } });
    if (existing && existing.id !== exceptId) throw new UserError(`${registrationNumber} is already registered as "${existing.name}".`);
}

// ─────────────────────────── Fleet (admin) ───────────────────────────

export const createCarAction = travelAction(async (admin, formData) => {
    const data = parse(carSchema, formData);
    await assertRegistrationFree(admin.officeId, data.registrationNumber);
    const car = await prisma.$transaction(async (tx) => {
        const created = await tx.car.create({ data: { ...data, officeId: admin.officeId } });
        await logActivity(tx, { officeId: admin.officeId, userId: admin.id, action: "CAR_CREATED", entityType: "Car", entityId: created.id, description: `Added car ${created.name} (${created.registrationNumber})` });
        return created;
    });
    refresh();
    return { message: `${car.name} (${car.registrationNumber}) added.` };
}, { access: "OFFICE_ADMIN" });

export const updateCarAction = travelAction(async (admin, carId, formData) => {
    const id = idSchema.parse(carId);
    const data = parse(carSchema, formData);
    const car = await prisma.car.findFirst({ where: { id, officeId: admin.officeId } });
    if (!car) throw new UserError("Car not found.");
    await assertRegistrationFree(admin.officeId, data.registrationNumber, id);
    if (data.status !== "ACTIVE") {
        const upcoming = await prisma.carRequest.count({ where: { carId: id, status: "ASSIGNED", date: { gte: isoToDbDate(todayISO()) } } });
        if (upcoming > 0) throw new UserError(`This car has ${upcoming} upcoming trip(s). Re-assign or cancel them before changing its status.`);
    }
    await prisma.$transaction(async (tx) => {
        await tx.car.update({ where: { id }, data });
        await logActivity(tx, { officeId: admin.officeId, userId: admin.id, action: "CAR_UPDATED", entityType: "Car", entityId: id, description: `Updated car ${data.name} (${data.registrationNumber})` });
    });
    refresh();
    return { message: "Car updated." };
}, { access: "OFFICE_ADMIN" });

export const setCarActiveAction = travelAction(async (admin, carId, active) => {
    const id = idSchema.parse(carId);
    const isActive = z.boolean().parse(active);
    const car = await prisma.car.findFirst({ where: { id, officeId: admin.officeId } });
    if (!car) throw new UserError("Car not found.");
    if (!isActive) {
        const upcoming = await prisma.carRequest.count({ where: { carId: id, status: "ASSIGNED" } });
        if (upcoming > 0) throw new UserError(`This car has ${upcoming} assigned trip(s). Complete, re-assign or cancel them first.`);
    }
    await prisma.$transaction(async (tx) => {
        await tx.car.update({ where: { id }, data: { isActive } });
        await logActivity(tx, { officeId: admin.officeId, userId: admin.id, action: isActive ? "CAR_RESTORED" : "CAR_ARCHIVED", entityType: "Car", entityId: id, description: `${isActive ? "Restored" : "Archived"} car ${car.name} (${car.registrationNumber})` });
    });
    refresh();
    return { message: isActive ? `${car.name} restored.` : `${car.name} archived. Its trip history is kept.` };
}, { access: "OFFICE_ADMIN" });

// ─────────────────────────── Requests (employee) ───────────────────────────

export const requestCarAction = travelAction(async (user, formData) => {
    const data = parse(carRequestSchema, formData);
    assertCarRequestRules(data);
    const request = await prisma.$transaction(async (tx) => {
        const created = await tx.carRequest.create({
            data: {
                officeId: user.officeId,
                userId: user.id,
                date: isoToDbDate(data.date),
                startMinute: data.startTime,
                endMinute: data.endTime,
                pickupLocation: data.pickupLocation,
                dropLocation: data.dropLocation,
                passengers: data.passengers,
                purpose: data.purpose,
                notes: data.notes,
            },
        });
        await notifyAdmins(tx, user.officeId, {
            type: "INFO",
            title: "New car request",
            message: `${user.name} needs a car on ${tripLabel(created)} — ${created.pickupLocation} → ${created.dropLocation}.`,
            link: "/cars",
        });
        await logActivity(tx, { officeId: user.officeId, userId: user.id, action: "CAR_REQUESTED", entityType: "CarRequest", entityId: created.id, description: `${user.name} requested a car for ${tripLabel(created)}` });
        return created;
    });
    refresh();
    return { message: "Car request submitted. You'll be notified when a car is assigned.", id: request.id };
}, { access: "OFFICE" });

/** Employee cancels their own request (pending, or assigned and not yet started). */
export const cancelMyCarRequestAction = travelAction(async (user, requestId) => {
    const id = idSchema.parse(requestId);
    const request = await prisma.carRequest.findFirst({ where: { id, userId: user.id, officeId: user.officeId } });
    if (!request || !["PENDING", "ASSIGNED"].includes(request.status)) throw new UserError("Only your own pending or assigned requests can be cancelled.");
    if (request.status === "ASSIGNED" && isPastSlot(dbDateToISO(request.date), request.startMinute)) {
        throw new UserError("This trip has already started. Please contact the admin.");
    }
    await prisma.$transaction(async (tx) => {
        const res = await tx.carRequest.updateMany({
            where: { id, userId: user.id, status: { in: ["PENDING", "ASSIGNED"] } },
            data: { status: "CANCELLED", cancellationReason: "Cancelled by employee" },
        });
        if (res.count === 0) throw new UserError("This request can no longer be cancelled.");
        if (request.status === "ASSIGNED") {
            await notifyAdmins(tx, user.officeId, {
                type: "WARNING",
                title: "Car trip cancelled by employee",
                message: `${user.name} cancelled the trip on ${tripLabel(request)}. The car is free again.`,
                link: "/cars?tab=trips",
            });
        }
        await logActivity(tx, { officeId: user.officeId, userId: user.id, action: "CAR_REQUEST_CANCELLED", entityType: "CarRequest", entityId: id, description: `${user.name} cancelled car request #${id}` });
    });
    refresh();
    return { message: "Request cancelled." };
});

// ─────────────────────────── Assignment (admin) ───────────────────────────

/** Assign (or change) the car and driver for a request. Conflict-checked under a row lock on the car. */
export const assignCarAction = travelAction(async (admin, formData) => {
    const data = parse(assignCarSchema, formData);
    const result = await prisma.$transaction(async (tx) => {
        if (!(await lockCar(tx, data.carId, admin.officeId))) throw new UserError("Car not found."); // first statement — see CAR_TX
        const request = await tx.carRequest.findFirst({ where: { id: data.requestId, officeId: admin.officeId }, include: { user: true } });
        if (!request) throw new UserError("Request not found.");
        if (!["PENDING", "ASSIGNED"].includes(request.status)) throw new UserError(`This request is already ${request.status.toLowerCase()}.`);
        const date = dbDateToISO(request.date);
        if (isPastSlot(date, request.endMinute)) throw new UserError("This trip's time has already passed.");

        const car = await tx.car.findUnique({ where: { id: data.carId } });
        if (!car.isActive || car.status !== "ACTIVE") throw new UserError(`${car.name} is not available (${car.isActive ? car.status.toLowerCase().replace("_", " ") : "archived"}).`);
        if (car.seats < request.passengers) throw new UserError(`${car.name} seats ${car.seats}, but the request is for ${request.passengers} passengers.`);
        const clash = await findCarConflict(tx, { carId: car.id, date, startMinute: request.startMinute, endMinute: request.endMinute, excludeId: request.id });
        if (clash) throw new UserError(`${car.name} is already assigned to ${clash.user.name} from ${timeRangeLabel(clash.startMinute, clash.endMinute)}.`);

        const res = await tx.carRequest.updateMany({
            where: { id: request.id, status: { in: ["PENDING", "ASSIGNED"] } },
            data: {
                status: "ASSIGNED",
                carId: car.id,
                driverName: data.driverName,
                driverPhone: data.driverPhone,
                adminNote: data.adminNote,
                assignedById: admin.id,
                assignedAt: new Date(),
                whatsappSentAt: null, // details changed → needs to be (re)sent
            },
        });
        if (res.count === 0) throw new UserError("This request was changed by someone else. Refresh and try again.");

        const reassigned = request.status === "ASSIGNED";
        await notify(tx, request.userId, {
            type: "SUCCESS",
            title: reassigned ? "Car assignment updated" : "Car assigned",
            message: `${car.name} (${car.registrationNumber}) for ${tripLabel(request)}${data.driverName ? `, driver ${data.driverName}` : ""}.`,
            link: "/car-booking",
        });
        await logActivity(tx, {
            officeId: admin.officeId,
            userId: admin.id,
            action: reassigned ? "CAR_REASSIGNED" : "CAR_ASSIGNED",
            entityType: "CarRequest",
            entityId: request.id,
            description: `${reassigned ? "Changed car to" : "Assigned"} ${car.name} (${car.registrationNumber}) for ${request.user.name}, ${tripLabel(request)}`,
        });
        return { car, request };
    }, CAR_TX);
    // No revalidate here: the dialog shows the "send on WhatsApp" step first and refreshes the page when closed.
    // Return the ready-made WhatsApp links so the dialog can offer "Send on WhatsApp" straight away.
    const fresh = await prisma.carRequest.findUnique({ where: { id: result.request.id }, include: { car: true, user: true } });
    const trip = serializeCarRequest(fresh, admin.office.name);
    return {
        message: `${result.car.name} assigned to ${result.request.user.name}.`,
        trip: { id: trip.id, userName: trip.userName, whatsappUrl: trip.whatsappUrl, driverWhatsappUrl: trip.driverWhatsappUrl, driverName: trip.driverName },
    };
}, { access: "OFFICE_ADMIN" });

export const rejectCarRequestAction = travelAction(async (admin, formData) => {
    const { requestId, reason } = parse(carReasonSchema, formData);
    const request = await prisma.carRequest.findFirst({ where: { id: requestId, officeId: admin.officeId }, include: { user: true } });
    if (!request) throw new UserError("Request not found.");
    await prisma.$transaction(async (tx) => {
        const res = await tx.carRequest.updateMany({
            where: { id: requestId, status: "PENDING" },
            data: { status: "REJECTED", rejectionReason: reason, assignedById: admin.id, assignedAt: new Date() },
        });
        if (res.count === 0) throw new UserError("Only pending requests can be rejected.");
        await notify(tx, request.userId, {
            type: "ERROR",
            title: "Car request rejected",
            message: `Your car request for ${tripLabel(request)} was rejected${reason ? `: ${reason}` : "."}`,
            link: "/car-booking",
        });
        await logActivity(tx, { officeId: admin.officeId, userId: admin.id, action: "CAR_REQUEST_REJECTED", entityType: "CarRequest", entityId: requestId, description: `Rejected ${request.user.name}'s car request for ${tripLabel(request)}${reason ? ` — ${reason}` : ""}` });
    });
    refresh();
    return { message: "Request rejected. The employee has been notified." };
}, { access: "OFFICE_ADMIN" });

export const cancelCarTripAction = travelAction(async (admin, formData) => {
    const { requestId, reason } = parse(carReasonSchema, formData);
    const request = await prisma.carRequest.findFirst({ where: { id: requestId, officeId: admin.officeId }, include: { user: true } });
    if (!request) throw new UserError("Trip not found.");
    await prisma.$transaction(async (tx) => {
        const res = await tx.carRequest.updateMany({ where: { id: requestId, status: "ASSIGNED" }, data: { status: "CANCELLED", cancellationReason: reason } });
        if (res.count === 0) throw new UserError("Only assigned trips can be cancelled.");
        await notify(tx, request.userId, {
            type: "WARNING",
            title: "Car trip cancelled",
            message: `Your car for ${tripLabel(request)} was cancelled by the admin${reason ? `: ${reason}` : "."}`,
            link: "/car-booking",
        });
        await logActivity(tx, { officeId: admin.officeId, userId: admin.id, action: "CAR_TRIP_CANCELLED", entityType: "CarRequest", entityId: requestId, description: `Cancelled ${request.user.name}'s trip on ${tripLabel(request)}${reason ? ` — ${reason}` : ""}` });
    });
    refresh();
    return { message: "Trip cancelled. The employee has been notified." };
}, { access: "OFFICE_ADMIN" });

export const completeCarTripAction = travelAction(async (admin, requestId) => {
    const id = idSchema.parse(requestId);
    const request = await prisma.carRequest.findFirst({ where: { id, officeId: admin.officeId }, include: { user: true } });
    if (!request) throw new UserError("Trip not found.");
    await prisma.$transaction(async (tx) => {
        const res = await tx.carRequest.updateMany({ where: { id, status: "ASSIGNED" }, data: { status: "COMPLETED", completedAt: new Date() } });
        if (res.count === 0) throw new UserError("Only assigned trips can be marked as completed.");
        await logActivity(tx, { officeId: admin.officeId, userId: admin.id, action: "CAR_TRIP_COMPLETED", entityType: "CarRequest", entityId: id, description: `Marked ${request.user.name}'s trip on ${tripLabel(request)} as completed` });
    });
    refresh();
    return { message: "Trip marked as completed." };
}, { access: "OFFICE_ADMIN" });

/** Records that the admin opened the WhatsApp message for this trip. */
export const markWhatsappSentAction = travelAction(async (admin, requestId) => {
    const id = idSchema.parse(requestId);
    const res = await prisma.carRequest.updateMany({ where: { id, officeId: admin.officeId, status: "ASSIGNED" }, data: { whatsappSentAt: new Date() } });
    if (res.count === 0) throw new UserError("Trip not found.");
    await logActivity(prisma, { officeId: admin.officeId, userId: admin.id, action: "CAR_WHATSAPP_SENT", entityType: "CarRequest", entityId: id, description: `Sent car details on WhatsApp for trip #${id}` });
    // No revalidate: the WhatsApp button refreshes the page itself (and the assign dialog waits until it's closed).
}, { access: "OFFICE_ADMIN" });
