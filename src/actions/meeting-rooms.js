"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parse, protectedAction, UserError } from "@/lib/action";
import { amenitySchema, meetingRoomSchema } from "@/lib/validation";
import { logActivity } from "@/lib/notify";
import { timeRangeLabel } from "@/lib/dates";

// Room configuration is for the office Admin only (brief: "Only Admins should be able to create
// and manage meeting rooms"). Blocking time and approving bookings use permissions instead.

const idSchema = z.coerce.number().int().positive();

function refresh() {
  revalidatePath("/meeting-rooms", "layout");
  revalidatePath("/boardroom", "layout");
}

function readRoom(formData) {
  return parse(meetingRoomSchema, {
    ...Object.fromEntries(formData.entries()),
    workingDays: formData.getAll("workingDays"),
    amenityIds: formData.getAll("amenityIds"),
    isActive: formData.get("isActive") === "on",
  });
}

async function checkRoom(officeId, data, exceptId) {
  const clash = await prisma.meetingRoom.findFirst({ where: { officeId, name: { equals: data.name, mode: "insensitive" }, NOT: exceptId ? { id: exceptId } : undefined } });
  if (clash) throw new UserError(`A room named "${clash.name}" already exists.`);
  const ids = [...new Set(data.amenityIds)];
  if (ids.length && (await prisma.amenity.count({ where: { id: { in: ids }, officeId } })) !== ids.length) throw new UserError("One of the selected facilities is not in your office.");
  return ids;
}

const roomData = (d) => ({
  name: d.name,
  location: d.location,
  capacity: d.capacity,
  openMinute: d.openTime,
  closeMinute: d.closeTime,
  workingDays: [...new Set(d.workingDays)].sort().join(","),
  isActive: d.isActive,
  notice: d.notice,
});

export const createMeetingRoomAction = protectedAction(async (admin, formData) => {
  const data = readRoom(formData);
  const amenityIds = await checkRoom(admin.officeId, data);
  await prisma.$transaction(async (tx) => {
    const room = await tx.meetingRoom.create({ data: { ...roomData(data), officeId: admin.officeId, amenities: { create: amenityIds.map((amenityId) => ({ amenityId })) } } });
    await logActivity(tx, { officeId: admin.officeId, userId: admin.id, action: "MEETING_ROOM_CREATED", entityType: "MeetingRoom", entityId: room.id, description: `Meeting room ${room.name} created (seats ${room.capacity})` });
  });
  refresh();
  return { message: `${data.name} added.` };
}, { access: "OFFICE_ADMIN" });

export const updateMeetingRoomAction = protectedAction(async (admin, roomId, formData) => {
  const id = idSchema.parse(roomId);
  const current = await prisma.meetingRoom.findFirst({ where: { id, officeId: admin.officeId } });
  if (!current) throw new UserError("Room not found.");
  const data = readRoom(formData);
  const amenityIds = await checkRoom(admin.officeId, data, id);
  await prisma.$transaction(async (tx) => {
    await tx.meetingRoom.update({ where: { id }, data: roomData(data) });
    await tx.meetingRoomAmenity.deleteMany({ where: { roomId: id, amenityId: { notIn: amenityIds } } });
    await tx.meetingRoomAmenity.createMany({ data: amenityIds.map((amenityId) => ({ roomId: id, amenityId })), skipDuplicates: true });
    await logActivity(tx, {
      officeId: admin.officeId,
      userId: admin.id,
      action: "MEETING_ROOM_UPDATED",
      entityType: "MeetingRoom",
      entityId: id,
      description: `Updated ${data.name}: seats ${data.capacity}, ${timeRangeLabel(data.openTime, data.closeTime)}, ${data.isActive ? "accepting requests" : "not accepting requests"}`,
    });
  });
  refresh();
  return { message: `${data.name} saved.` };
}, { access: "OFFICE_ADMIN" });

/** Deactivating stops new requests; existing bookings stay (cancel them separately if needed). */
export const setMeetingRoomActiveAction = protectedAction(async (admin, roomId, active) => {
  const id = idSchema.parse(roomId);
  const isActive = z.boolean().parse(active);
  const room = await prisma.meetingRoom.findFirst({ where: { id, officeId: admin.officeId } });
  if (!room) throw new UserError("Room not found.");
  await prisma.$transaction(async (tx) => {
    await tx.meetingRoom.update({ where: { id }, data: { isActive } });
    await logActivity(tx, { officeId: admin.officeId, userId: admin.id, action: isActive ? "MEETING_ROOM_ACTIVATED" : "MEETING_ROOM_DEACTIVATED", entityType: "MeetingRoom", entityId: id, description: `${room.name} ${isActive ? "is accepting requests again" : "stopped accepting requests"}` });
  });
  refresh();
  return { message: isActive ? `${room.name} is accepting requests again.` : `${room.name} no longer accepts new requests. Existing bookings are kept.` };
}, { access: "OFFICE_ADMIN" });

// ─────────────── Facilities (amenities) ───────────────

async function assertAmenityFree(officeId, name, exceptId) {
  const clash = await prisma.amenity.findFirst({ where: { officeId, name: { equals: name, mode: "insensitive" }, NOT: exceptId ? { id: exceptId } : undefined } });
  if (clash) throw new UserError(`A facility named "${clash.name}" already exists.`);
}

export const createAmenityAction = protectedAction(async (admin, formData) => {
  const data = parse(amenitySchema, formData);
  await assertAmenityFree(admin.officeId, data.name);
  await prisma.$transaction(async (tx) => {
    const a = await tx.amenity.create({ data: { ...data, officeId: admin.officeId } });
    await logActivity(tx, { officeId: admin.officeId, userId: admin.id, action: "AMENITY_CREATED", entityType: "Amenity", entityId: a.id, description: `Facility ${a.name} added` });
  });
  refresh();
  return { message: `${data.name} added.` };
}, { access: "OFFICE_ADMIN" });

export const updateAmenityAction = protectedAction(async (admin, amenityId, formData) => {
  const id = idSchema.parse(amenityId);
  const data = parse(amenitySchema, formData);
  if (!(await prisma.amenity.findFirst({ where: { id, officeId: admin.officeId } }))) throw new UserError("Facility not found.");
  await assertAmenityFree(admin.officeId, data.name, id);
  await prisma.amenity.update({ where: { id }, data });
  refresh();
  return { message: "Facility saved." };
}, { access: "OFFICE_ADMIN" });

export const setAmenityActiveAction = protectedAction(async (admin, amenityId, active) => {
  const id = idSchema.parse(amenityId);
  const isActive = z.boolean().parse(active);
  const a = await prisma.amenity.findFirst({ where: { id, officeId: admin.officeId } });
  if (!a) throw new UserError("Facility not found.");
  await prisma.$transaction(async (tx) => {
    await tx.amenity.update({ where: { id }, data: { isActive } });
    await logActivity(tx, { officeId: admin.officeId, userId: admin.id, action: isActive ? "AMENITY_ACTIVATED" : "AMENITY_DEACTIVATED", entityType: "Amenity", entityId: id, description: `Facility ${a.name} ${isActive ? "activated" : "deactivated"}` });
  });
  refresh();
  return { message: isActive ? `${a.name} is available again.` : `${a.name} hidden from booking forms.` };
}, { access: "OFFICE_ADMIN" });
