"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parse, protectedAction, UserError } from "@/lib/action";
import { blockTimeSchema, bookingRequestSchema, reasonSchema } from "@/lib/validation";
import { logActivity, notify, notifyAdmins } from "@/lib/notify";
import { assertRequestRules, BOOKING_TX, bookingLabel, findApprovedOverlap, getRoom, isPastSlot, lockRoom } from "@/lib/boardroom";
import { dbDateToISO, isoToDbDate, timeRangeLabel } from "@/lib/dates";


function refresh() {
  revalidatePath("/", "layout"); // sidebar pending badge + dashboards
}

/** Every decision on a booking is kept as its own approval record (who, what, when, why). */
function recordApproval(tx, bookingId, actorId, action, note) {
  return tx.meetingBookingApproval.create({ data: { bookingId, actorId, action, note: note ? String(note).slice(0, 255) : null } });
}

async function roomOrFail(officeId, roomId, db) {
  const room = await getRoom(officeId, roomId, db);
  if (!room) throw new UserError("Select a meeting room in your office.");
  return room;
}

/** Reject pending requests that overlap a slot that has just been taken. */
async function autoRejectOverlapping(tx, { roomId, date, startTime, endTime, excludeId, reason, adminId }) {
  const overlapping = await tx.meetingRoomBooking.findMany({
    where: {
      roomId,
      date: isoToDbDate(date),
      status: "PENDING",
      startMinute: { lt: endTime },
      endMinute: { gt: startTime },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
  });
  for (const b of overlapping) {
    await tx.meetingRoomBooking.update({
      where: { id: b.id },
      data: { status: "REJECTED", rejectionReason: reason, reviewedById: adminId, reviewedAt: new Date() },
    });
    await recordApproval(tx, b.id, adminId, "REJECTED", `Automatic: ${reason}`);
    await notify(tx, b.userId, {
      type: "ERROR",
      title: "Meeting room request rejected",
      message: `"${b.title}" on ${bookingLabel(b)} was rejected: ${reason}`,
      link: "/my-requests",
    });
  }
  return overlapping.length;
}

// ─────────────────────────── Employee ───────────────────────────

export const requestBookingAction = protectedAction(async (user, formData) => {
  const data = parse(bookingRequestSchema, formData);
  const room = await roomOrFail(user.officeId, data.roomId);
  assertRequestRules(room, data);
  const amenityIds = [...new Set(data.amenityIds)];
  if (amenityIds.length) {
    const known = await prisma.amenity.findMany({ where: { id: { in: amenityIds }, officeId: user.officeId, isActive: true } });
    if (known.length !== amenityIds.length) throw new UserError("One of the selected facilities is not available in your office.");
    const has = new Set(room.amenities.map((a) => a.amenityId));
    const missing = known.filter((a) => !has.has(a.id));
    if (missing.length) throw new UserError(`${room.name} has no ${missing.map((a) => a.name).join(", ")}. Pick a room that has it.`);
  }

  const booking = await prisma.$transaction(async (tx) => {
    await lockRoom(tx, room.id);
    const taken = await findApprovedOverlap(tx, { roomId: room.id, ...data });
    if (taken) throw new UserError("That time is no longer available. Please choose another slot or room.");
    const ownOverlap = await tx.meetingRoomBooking.findFirst({
      where: { userId: user.id, date: isoToDbDate(data.date), status: "PENDING", startMinute: { lt: data.endTime }, endMinute: { gt: data.startTime } },
    });
    if (ownOverlap) throw new UserError("You already have a pending request that overlaps this time.");

    const created = await tx.meetingRoomBooking.create({
      data: {
        officeId: user.officeId,
        roomId: room.id,
        userId: user.id,
        title: data.title,
        notes: data.notes,
        attendees: data.attendees,
        date: isoToDbDate(data.date),
        startMinute: data.startTime,
        endMinute: data.endTime,
        requestedAmenities: { create: amenityIds.map((amenityId) => ({ amenityId })) },
      },
    });
    await notifyAdmins(tx, user.officeId, {
      type: "INFO",
      title: "New meeting room request",
      message: `${user.name} requested ${room.name} for "${created.title}" on ${bookingLabel(created)}.`,
      link: "/boardroom",
    }, { permission: "meeting_rooms.approve" });
    await logActivity(tx, { officeId: user.officeId, userId: user.id, action: "BOOKING_REQUESTED", entityType: "MeetingRoomBooking", entityId: created.id, description: `${user.name} requested ${room.name} for ${bookingLabel(created)}` });
    return created;
  }, BOOKING_TX);
  refresh();
  return { message: "Booking request submitted. You'll be notified when it is approved or rejected.", id: booking.id };
}, { permission: "meeting_rooms.request" });

export const withdrawRequestAction = protectedAction(async (user, bookingId) => {
  const id = z.coerce.number().int().positive().parse(bookingId);
  // Only the requester, only while still pending.
  const res = await prisma.meetingRoomBooking.updateMany({
    where: { id, userId: user.id, status: "PENDING" },
    data: { status: "CANCELLED", cancellationReason: "Withdrawn by employee" },
  });
  if (res.count === 0) throw new UserError("Only your own pending requests can be withdrawn.");
  await recordApproval(prisma, id, user.id, "WITHDRAWN");
  await logActivity(prisma, { officeId: user.officeId, userId: user.id, action: "BOOKING_WITHDRAWN", entityType: "MeetingRoomBooking", entityId: id, description: `${user.name} withdrew booking request #${id}` });
  refresh();
  return { message: "Request withdrawn." };
}, { permission: "meeting_rooms.request" });

// ─────────────────────────── Office admin ───────────────────────────

export const approveBookingAction = protectedAction(async (admin, bookingId) => {
  const id = z.coerce.number().int().positive().parse(bookingId);
  const target = await prisma.meetingRoomBooking.findFirst({ where: { id, officeId: admin.officeId }, select: { roomId: true } });
  if (!target) throw new UserError("Request not found.");

  const result = await prisma.$transaction(async (tx) => {
    await lockRoom(tx, target.roomId); // first statement — see BOOKING_TX
    const booking = await tx.meetingRoomBooking.findUnique({ where: { id }, include: { user: true, room: true } });
    if (booking.status !== "PENDING") throw new UserError(`This request is already ${booking.status.toLowerCase()}.`);
    const date = dbDateToISO(booking.date);
    if (isPastSlot(date, booking.startMinute)) throw new UserError("This request is for a time that has already started or passed. Reject it instead.");

    const clash = await findApprovedOverlap(tx, { roomId: booking.roomId, date, startTime: booking.startMinute, endTime: booking.endMinute, excludeId: id });
    if (clash) throw new UserError(`Cannot approve: it overlaps "${clash.title}" (${timeRangeLabel(clash.startMinute, clash.endMinute)}), which is already approved.`);

    const res = await tx.meetingRoomBooking.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "APPROVED", reviewedById: admin.id, reviewedAt: new Date(), rejectionReason: null },
    });
    if (res.count === 0) throw new UserError("This request was already reviewed.");
    await recordApproval(tx, id, admin.id, "APPROVED");
    const rejected = await autoRejectOverlapping(tx, {
      roomId: booking.roomId,
      date,
      startTime: booking.startMinute,
      endTime: booking.endMinute,
      excludeId: id,
      reason: "The room was booked for another meeting at this time.",
      adminId: admin.id,
    });
    await notify(tx, booking.userId, {
      type: "SUCCESS",
      title: "Meeting room request approved",
      message: `${booking.room.name} for "${booking.title}" on ${bookingLabel(booking)} is confirmed.`,
      link: "/my-requests",
    });
    await logActivity(tx, { officeId: admin.officeId, userId: admin.id, action: "BOOKING_APPROVED", entityType: "MeetingRoomBooking", entityId: id, description: `Approved ${booking.user.name}'s booking "${booking.title}" for ${bookingLabel(booking)}` });
    return { booking, rejected };
  }, BOOKING_TX);
  refresh();
  return {
    message: `Approved "${result.booking.title}".${result.rejected ? ` ${result.rejected} overlapping request(s) were automatically rejected.` : ""}`,
  };
}, { permission: "meeting_rooms.approve" });

export const rejectBookingAction = protectedAction(async (admin, formData) => {
  const { bookingId, reason } = parse(reasonSchema, formData);
  const booking = await prisma.meetingRoomBooking.findFirst({ where: { id: bookingId, officeId: admin.officeId }, include: { user: true } });
  if (!booking) throw new UserError("Request not found.");
  await prisma.$transaction(async (tx) => {
    const res = await tx.meetingRoomBooking.updateMany({
      where: { id: bookingId, officeId: admin.officeId, status: "PENDING" },
      data: { status: "REJECTED", rejectionReason: reason, reviewedById: admin.id, reviewedAt: new Date() },
    });
    if (res.count === 0) throw new UserError("Only pending requests can be rejected.");
    await recordApproval(tx, bookingId, admin.id, "REJECTED", reason);
    await notify(tx, booking.userId, {
      type: "ERROR",
      title: "Meeting room request rejected",
      message: `"${booking.title}" on ${bookingLabel(booking)} was rejected${reason ? `: ${reason}` : "."}`,
      link: "/my-requests",
    });
    await logActivity(tx, { officeId: admin.officeId, userId: admin.id, action: "BOOKING_REJECTED", entityType: "MeetingRoomBooking", entityId: bookingId, description: `Rejected ${booking.user.name}'s booking "${booking.title}"${reason ? ` — ${reason}` : ""}` });
  });
  refresh();
  return { message: "Request rejected. The employee has been notified." };
}, { permission: "meeting_rooms.approve" });

export const cancelBookingAction = protectedAction(async (admin, formData) => {
  const { bookingId, reason } = parse(reasonSchema, formData);
  const booking = await prisma.meetingRoomBooking.findFirst({ where: { id: bookingId, officeId: admin.officeId }, include: { user: true } });
  if (!booking) throw new UserError("Booking not found.");
  await prisma.$transaction(async (tx) => {
    const res = await tx.meetingRoomBooking.updateMany({
      where: { id: bookingId, officeId: admin.officeId, status: "APPROVED" },
      data: { status: "CANCELLED", cancellationReason: reason, reviewedById: admin.id, reviewedAt: new Date() },
    });
    if (res.count === 0) throw new UserError("Only approved bookings can be cancelled.");
    await recordApproval(tx, bookingId, admin.id, "CANCELLED", reason);
    if (booking.type === "MEETING" && booking.userId !== admin.id) {
      await notify(tx, booking.userId, {
        type: "WARNING",
        title: "Meeting room booking cancelled",
        message: `"${booking.title}" on ${bookingLabel(booking)} was cancelled by the admin${reason ? `: ${reason}` : "."}`,
        link: "/my-requests",
      });
    }
    await logActivity(tx, {
      officeId: admin.officeId,
      userId: admin.id,
      action: "BOOKING_CANCELLED",
      entityType: "MeetingRoomBooking",
      entityId: bookingId,
      description: `Cancelled ${booking.type === "BLOCKED" ? "block" : "booking"} "${booking.title}" for ${bookingLabel(booking)}${reason ? ` — ${reason}` : ""}`,
    });
  });
  refresh();
  return { message: booking.type === "BLOCKED" ? "Blocked time removed." : "Booking cancelled. The employee has been notified." };
}, { permission: "meeting_rooms.approve" });

/** Admin reschedules / edits a pending or approved booking, optionally moving it to another room (conflict-checked). */
export const updateBookingAction = protectedAction(async (admin, bookingId, formData) => {
  const id = z.coerce.number().int().positive().parse(bookingId);
  const data = parse(bookingRequestSchema, formData);
  const target = await prisma.meetingRoomBooking.findFirst({ where: { id, officeId: admin.officeId }, select: { roomId: true } });
  if (!target) throw new UserError("Booking not found.");
  const room = await roomOrFail(admin.officeId, data.roomId);
  if (data.attendees > room.capacity) throw new UserError(`${room.name} seats at most ${room.capacity} people.`);
  if (isPastSlot(data.date, data.startTime)) throw new UserError("You cannot move a booking to a time that has already passed.");

  const booking = await prisma.$transaction(async (tx) => {
    // Lock both rooms in id order (first statements — see BOOKING_TX) so two moves can't deadlock.
    for (const rid of [...new Set([target.roomId, room.id])].sort((x, y) => x - y)) await lockRoom(tx, rid);
    const existing = await tx.meetingRoomBooking.findUnique({ where: { id } });
    if (!["PENDING", "APPROVED"].includes(existing.status)) throw new UserError("Only pending or approved bookings can be changed.");
    const clash = await findApprovedOverlap(tx, { roomId: room.id, ...data, excludeId: id });
    if (clash) throw new UserError(`That time overlaps "${clash.title}" (${timeRangeLabel(clash.startMinute, clash.endMinute)}) in ${room.name}.`);
    const updated = await tx.meetingRoomBooking.update({
      where: { id },
      data: { roomId: room.id, title: data.title, notes: data.notes, attendees: data.attendees, date: isoToDbDate(data.date), startMinute: data.startTime, endMinute: data.endTime },
    });
    await recordApproval(tx, id, admin.id, "UPDATED", `${room.name}, ${bookingLabel(updated)}`);
    if (existing.status === "APPROVED") {
      await autoRejectOverlapping(tx, { roomId: room.id, date: data.date, startTime: data.startTime, endTime: data.endTime, excludeId: id, reason: "The room was booked for another meeting at this time.", adminId: admin.id });
    }
    if (existing.type === "MEETING" && existing.userId !== admin.id) {
      await notify(tx, existing.userId, { type: "INFO", title: "Meeting room booking updated", message: `The admin changed "${updated.title}" to ${room.name}, ${bookingLabel(updated)}.`, link: "/my-requests" });
    }
    await logActivity(tx, { officeId: admin.officeId, userId: admin.id, action: "BOOKING_UPDATED", entityType: "MeetingRoomBooking", entityId: id, description: `Changed booking "${updated.title}" to ${room.name}, ${bookingLabel(updated)}` });
    return updated;
  }, BOOKING_TX);
  refresh();
  return { message: `Booking updated to ${room.name}, ${bookingLabel(booking)}.` };
}, { permission: "meeting_rooms.approve" });

/** Admin blocks the room (maintenance, leadership meeting …). Acts as an approved booking. */
export const blockTimeAction = protectedAction(async (admin, formData) => {
  const data = parse(blockTimeSchema, formData);
  if (isPastSlot(data.date, data.startTime)) throw new UserError("You cannot block a time that has already passed.");
  const room = await roomOrFail(admin.officeId, data.roomId);
  const rejected = await prisma.$transaction(async (tx) => {
    await lockRoom(tx, room.id);
    const clash = await findApprovedOverlap(tx, { roomId: room.id, ...data });
    if (clash) throw new UserError(`That time overlaps the approved booking "${clash.title}" (${timeRangeLabel(clash.startMinute, clash.endMinute)}). Cancel it first.`);
    const block = await tx.meetingRoomBooking.create({
      data: {
        officeId: admin.officeId,
        roomId: room.id,
        userId: admin.id,
        type: "BLOCKED",
        title: data.title,
        attendees: 0,
        date: isoToDbDate(data.date),
        startMinute: data.startTime,
        endMinute: data.endTime,
        status: "APPROVED",
        reviewedById: admin.id,
        reviewedAt: new Date(),
      },
    });
    const count = await autoRejectOverlapping(tx, {
      roomId: room.id,
      date: data.date,
      startTime: data.startTime,
      endTime: data.endTime,
      excludeId: block.id,
      reason: `${room.name} is unavailable at this time (${data.title}).`,
      adminId: admin.id,
    });
    await logActivity(tx, { officeId: admin.officeId, userId: admin.id, action: "BOARDROOM_BLOCKED", entityType: "MeetingRoomBooking", entityId: block.id, description: `Blocked ${room.name} for ${bookingLabel(block)} — ${data.title}` });
    return count;
  }, BOOKING_TX);
  refresh();
  return { message: `Time blocked.${rejected ? ` ${rejected} overlapping request(s) were rejected.` : ""}` };
}, { permission: "meeting_rooms.manage" });
