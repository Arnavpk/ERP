"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parse, protectedAction, UserError } from "@/lib/action";
import { brandSchema, locationSchema, officeSchema } from "@/lib/validation";
import { logActivity } from "@/lib/notify";
import { ensureOfficeDefaults } from "@/lib/seed-data.mjs";

// Global Settings (Super Admin only): brands → locations → offices. Nothing here is hardcoded:
// new brands, locations and offices are plain rows. Deactivating any level blocks sign-in for the
// people underneath it (see accessProblem in lib/access.mjs); no data is deleted.

const SUPER = { access: "SUPER_ADMIN" };
const idSchema = z.coerce.number().int().positive();
const flag = z.boolean();

function refresh() {
  revalidatePath("/", "layout");
}

const ci = (value) => ({ equals: value, mode: "insensitive" });

// ─────────────── Brands ───────────────

async function assertBrandFree({ name, code }, exceptId) {
  const clash = await prisma.brand.findFirst({ where: { OR: [{ name: ci(name) }, { code: ci(code) }], NOT: exceptId ? { id: exceptId } : undefined } });
  if (clash) throw new UserError(clash.name.toLowerCase() === name.toLowerCase() ? `A brand named "${clash.name}" already exists.` : `Code ${clash.code} is already used by ${clash.name}.`);
}

export const createBrandAction = protectedAction(async (actor, formData) => {
  const data = parse(brandSchema, formData);
  await assertBrandFree(data);
  const brand = await prisma.$transaction(async (tx) => {
    const created = await tx.brand.create({ data });
    await logActivity(tx, { userId: actor.id, action: "BRAND_CREATED", entityType: "Brand", entityId: created.id, description: `Brand ${created.name} (${created.code}) created` });
    return created;
  });
  refresh();
  return { message: `${brand.name} created. Next: add its locations.` };
}, SUPER);

export const updateBrandAction = protectedAction(async (actor, brandId, formData) => {
  const id = idSchema.parse(brandId);
  const data = parse(brandSchema, formData);
  await assertBrandFree(data, id);
  await prisma.$transaction(async (tx) => {
    await tx.brand.update({ where: { id }, data });
    await logActivity(tx, { userId: actor.id, action: "BRAND_UPDATED", entityType: "Brand", entityId: id, description: `Brand ${data.name} updated` });
  });
  refresh();
  return { message: "Brand updated." };
}, SUPER);

export const setBrandActiveAction = protectedAction(async (actor, brandId, active) => {
  const id = idSchema.parse(brandId);
  const isActive = flag.parse(active);
  const brand = await prisma.brand.findUnique({ where: { id } });
  if (!brand) throw new UserError("Brand not found.");
  await prisma.$transaction(async (tx) => {
    await tx.brand.update({ where: { id }, data: { isActive } });
    await logActivity(tx, { userId: actor.id, action: isActive ? "BRAND_ACTIVATED" : "BRAND_DEACTIVATED", entityType: "Brand", entityId: id, description: `Brand ${brand.name} ${isActive ? "activated" : "deactivated"}` });
  });
  refresh();
  return { message: isActive ? `${brand.name} is active again.` : `${brand.name} deactivated. People in its offices can no longer sign in; all data is kept.` };
}, SUPER);

// ─────────────── Locations ───────────────

async function activeBrand(id) {
  const brand = await prisma.brand.findUnique({ where: { id } });
  if (!brand) throw new UserError("Brand not found.");
  if (!brand.isActive) throw new UserError(`${brand.name} is inactive. Activate it before adding locations.`);
  return brand;
}

async function assertLocationFree(brandId, name, exceptId) {
  const clash = await prisma.location.findFirst({ where: { brandId, name: ci(name), NOT: exceptId ? { id: exceptId } : undefined } });
  if (clash) throw new UserError(`This brand already has a location named "${clash.name}".`);
}

export const createLocationAction = protectedAction(async (actor, formData) => {
  const data = parse(locationSchema, formData);
  const brand = await activeBrand(data.brandId);
  await assertLocationFree(data.brandId, data.name);
  await prisma.$transaction(async (tx) => {
    const created = await tx.location.create({ data });
    await logActivity(tx, { userId: actor.id, action: "LOCATION_CREATED", entityType: "Location", entityId: created.id, description: `Location ${created.name} created under ${brand.name}` });
  });
  refresh();
  return { message: `${data.name} added to ${brand.name}.` };
}, SUPER);

export const updateLocationAction = protectedAction(async (actor, locationId, formData) => {
  const id = idSchema.parse(locationId);
  const data = parse(locationSchema, formData);
  const current = await prisma.location.findUnique({ where: { id } });
  if (!current) throw new UserError("Location not found.");
  // A location stays with its brand: brand-level settings (email, WhatsApp) and history depend on it.
  if (data.brandId !== current.brandId) throw new UserError("A location can't move to another brand. Create a new location instead.");
  await assertLocationFree(current.brandId, data.name, id);
  await prisma.$transaction(async (tx) => {
    await tx.location.update({ where: { id }, data: { name: data.name, city: data.city, state: data.state, country: data.country } });
    await logActivity(tx, { userId: actor.id, action: "LOCATION_UPDATED", entityType: "Location", entityId: id, description: `Location ${data.name} updated` });
  });
  refresh();
  return { message: "Location updated." };
}, SUPER);

export const setLocationActiveAction = protectedAction(async (actor, locationId, active) => {
  const id = idSchema.parse(locationId);
  const isActive = flag.parse(active);
  const location = await prisma.location.findUnique({ where: { id }, include: { brand: true } });
  if (!location) throw new UserError("Location not found.");
  if (isActive && !location.brand.isActive) throw new UserError(`Activate ${location.brand.name} first.`);
  await prisma.$transaction(async (tx) => {
    await tx.location.update({ where: { id }, data: { isActive } });
    await logActivity(tx, { userId: actor.id, action: isActive ? "LOCATION_ACTIVATED" : "LOCATION_DEACTIVATED", entityType: "Location", entityId: id, description: `Location ${location.name} (${location.brand.name}) ${isActive ? "activated" : "deactivated"}` });
  });
  refresh();
  return { message: isActive ? `${location.name} is active again.` : `${location.name} deactivated. People in its offices can no longer sign in; all data is kept.` };
}, SUPER);

// ─────────────── Offices ───────────────

async function activeLocation(id) {
  const location = await prisma.location.findUnique({ where: { id }, include: { brand: true } });
  if (!location) throw new UserError("Location not found.");
  if (!location.brand.isActive) throw new UserError(`${location.brand.name} is inactive. Activate it first.`);
  if (!location.isActive) throw new UserError(`${location.name} is inactive. Activate it first.`);
  return location;
}

async function assertOfficeFree(locationId, name, exceptId) {
  const clash = await prisma.office.findFirst({ where: { locationId, name: ci(name), NOT: exceptId ? { id: exceptId } : undefined } });
  if (clash) throw new UserError(`This location already has an office named "${clash.name}".`);
}

export const createOfficeAction = protectedAction(async (actor, formData) => {
  const data = parse(officeSchema, formData);
  const location = await activeLocation(data.locationId);
  await assertOfficeFree(data.locationId, data.name);
  const office = await prisma.$transaction(async (tx) => {
    const created = await tx.office.create({ data: { ...data, city: data.city ?? location.city } });
    await ensureOfficeDefaults(tx, created.id); // starter categories, amenities and a meeting room
    await logActivity(tx, { officeId: created.id, userId: actor.id, action: "OFFICE_CREATED", entityType: "Office", entityId: created.id, description: `Office ${created.name} created under ${location.brand.name} · ${location.name}` });
    return created;
  }, { timeout: 20000 });
  refresh();
  return { message: `${office.name} created. Next: assign its Admin.`, officeId: office.id };
}, SUPER);

export const updateOfficeAction = protectedAction(async (actor, officeId, formData) => {
  const id = idSchema.parse(officeId);
  const data = parse(officeSchema, formData);
  const current = await prisma.office.findUnique({ where: { id }, include: { location: true } });
  if (!current) throw new UserError("Office not found.");
  if (data.locationId !== current.locationId) {
    const target = await activeLocation(data.locationId);
    // Brand-level settings and reports follow the brand, so an office only moves within its brand.
    if (current.location && target.brandId !== current.location.brandId) throw new UserError("An office can only move to another location of the same brand.");
  }
  await assertOfficeFree(data.locationId, data.name, id);
  await prisma.$transaction(async (tx) => {
    await tx.office.update({ where: { id }, data });
    await logActivity(tx, { officeId: id, userId: actor.id, action: "OFFICE_UPDATED", entityType: "Office", entityId: id, description: `Office ${data.name} updated` });
  });
  refresh();
  return { message: "Office updated." };
}, SUPER);

export const setOfficeActiveAction = protectedAction(async (actor, officeId, active) => {
  const id = idSchema.parse(officeId);
  const isActive = flag.parse(active);
  const office = await prisma.office.findUnique({ where: { id }, include: { location: { include: { brand: true } } } });
  if (!office) throw new UserError("Office not found.");
  if (isActive && office.location && (!office.location.isActive || !office.location.brand.isActive)) {
    throw new UserError(`Activate ${office.location.brand.isActive ? office.location.name : office.location.brand.name} first.`);
  }
  await prisma.$transaction(async (tx) => {
    await tx.office.update({ where: { id }, data: { isActive } });
    await logActivity(tx, { officeId: id, userId: actor.id, action: isActive ? "OFFICE_ACTIVATED" : "OFFICE_DEACTIVATED", entityType: "Office", entityId: id, description: `Office ${office.name} ${isActive ? "activated" : "deactivated"}` });
  });
  refresh();
  return { message: isActive ? `${office.name} is active again.` : `${office.name} deactivated. Its people can no longer sign in; all data is kept.` };
}, SUPER);
