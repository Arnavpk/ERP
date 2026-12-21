"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertCan, parse, protectedAction, UserError } from "@/lib/action";
import { assetCategorySchema, assetSchema, assignAssetSchema, returnAssetSchema, transferAssetSchema } from "@/lib/validation";
import { logActivity, notify } from "@/lib/notify";
import { ASSET_CONDITION_LABEL, ASSET_STATUS_LABEL } from "@/lib/constants";
import { formatDateOnly, isoToDbDate } from "@/lib/dates";


const idSchema = z.coerce.number().int().positive();

function refresh() {
  revalidatePath("/assets", "layout");
  revalidatePath("/my-assets");
  revalidatePath("/dashboard");
  revalidatePath("/reports");
}

function toDb(data) {
  return { ...data, purchaseDate: data.purchaseDate ? isoToDbDate(data.purchaseDate) : null };
}

async function assertTagFree(officeId, assetTag, exceptId) {
  const existing = await prisma.asset.findFirst({ where: { officeId, assetTag } });
  if (existing && existing.id !== exceptId) throw new UserError(`Asset ID ${assetTag} is already used by "${existing.name}".`);
}

async function getCategory(officeId, id) {
  const category = await prisma.assetCategory.findFirst({ where: { id, officeId, isActive: true } });
  if (!category) throw new UserError("Selected category does not exist.");
  return category;
}

export const createAssetAction = protectedAction(async (user, formData) => {
  const data = parse(assetSchema, formData);
  if (data.status === "ASSIGNED") throw new UserError("Register the asset first, then use Assign to give it to an employee.");
  const category = await getCategory(user.officeId, data.categoryId);
  assertCan(user, "assets.create", { categoryId: category.id });
  if (!category.assignable && !data.location) throw new UserError(`${category.name} is tracked by location. Please enter its physical location.`);
  await assertTagFree(user.officeId, data.assetTag);

  const asset = await prisma.$transaction(async (tx) => {
    const created = await tx.asset.create({ data: { ...toDb(data), officeId: user.officeId } });
    await tx.assetEvent.create({
      data: { assetId: created.id, userId: user.id, type: "CREATED", toValue: created.status, description: `Registered ${created.name} (${created.assetTag})${created.location ? ` at ${created.location}` : ""}` },
    });
    await logActivity(tx, { officeId: user.officeId, userId: user.id, action: "ASSET_CREATED", entityType: "Asset", entityId: created.id, description: `Registered asset ${created.assetTag} — ${created.name}` });
    return created;
  });
  refresh();
  return { message: `${asset.name} (${asset.assetTag}) registered.`, id: asset.id };
}, { permission: "assets.create" });

export const updateAssetAction = protectedAction(async (user, assetId, formData) => {
  const id = z.coerce.number().int().positive().parse(assetId);
  const data = parse(assetSchema, formData);
  const asset = await prisma.asset.findFirst({
    where: { id, officeId: user.officeId },
    include: { assignments: { where: { returnedAt: null }, take: 1 } },
  });
  if (!asset) throw new UserError("Asset not found.");
  assertCan(user, "assets.edit", { categoryId: asset.categoryId });
  const assigned = asset.assignments.length > 0;
  const category = await getCategory(user.officeId, data.categoryId);
  assertCan(user, "assets.edit", { categoryId: category.id });
  await assertTagFree(user.officeId, data.assetTag, id);

  if (assigned && data.status !== "ASSIGNED") throw new UserError("This asset is assigned. Mark it as returned before changing its status.");
  if (!assigned && data.status === "ASSIGNED") throw new UserError("Use Assign to give this asset to an employee.");
  if (assigned && !category.assignable) throw new UserError(`${category.name} assets cannot be assigned. Return the asset before changing the category.`);
  if (!category.assignable && !data.location) throw new UserError(`${category.name} is tracked by location. Please enter its physical location.`);

  await prisma.$transaction(async (tx) => {
    await tx.asset.update({ where: { id }, data: toDb(data) });
    const events = [];
    if (asset.condition !== data.condition) {
      events.push({
        type: "CONDITION_CHANGED",
        fromValue: asset.condition,
        toValue: data.condition,
        description: `Condition changed from ${ASSET_CONDITION_LABEL[asset.condition]} to ${ASSET_CONDITION_LABEL[data.condition]}`,
      });
    }
    if (asset.status !== data.status) {
      events.push({
        type: "STATUS_CHANGED",
        fromValue: asset.status,
        toValue: data.status,
        description: `Status changed from ${ASSET_STATUS_LABEL[asset.status]} to ${ASSET_STATUS_LABEL[data.status]}`,
      });
    }
    const detailFields = ["name", "categoryId", "assetTag", "brandModel", "serialNumber", "location", "remarks"];
    const changed = detailFields.filter((f) => String(asset[f] ?? "") !== String(data[f] ?? ""));
    const oldDate = asset.purchaseDate ? asset.purchaseDate.toISOString().slice(0, 10) : null;
    if (oldDate !== data.purchaseDate) changed.push("purchaseDate");
    if (changed.length) {
      events.push({ type: "UPDATED", description: `Updated ${changed.join(", ")}${changed.includes("location") ? ` (location: ${data.location || "—"})` : ""}` });
    }
    for (const e of events) await tx.assetEvent.create({ data: { assetId: id, userId: user.id, ...e } });
    await logActivity(tx, { officeId: user.officeId, userId: user.id, action: "ASSET_UPDATED", entityType: "Asset", entityId: id, description: `Updated asset ${data.assetTag}${events.length ? `: ${events.map((e) => e.description).join("; ")}` : ""}` });
  });
  refresh();
  return { message: "Asset updated." };
}, { permission: "assets.edit" });

export const assignAssetAction = protectedAction(async (user, formData) => {
  const data = parse(assignAssetSchema, formData);

  const result = await prisma.$transaction(async (tx) => {
    const asset = await tx.asset.findFirst({ where: { id: data.assetId, officeId: user.officeId }, include: { category: true } });
    if (!asset || !asset.isActive) throw new UserError("Asset not found or archived.");
    assertCan(user, "assets.assign", { categoryId: asset.categoryId });
    if (!asset.category.assignable) throw new UserError(`${asset.category.name} is tracked by location and cannot be assigned to a person.`);
    const employee = await tx.user.findFirst({ where: { id: data.userId, officeId: user.officeId } });
    if (!employee || !employee.isActive) throw new UserError("Selected employee is not active in this office.");

    // Conditional update: only one assignment can win, even if two admins click at once.
    const res = await tx.asset.updateMany({
      where: { id: asset.id, officeId: user.officeId, status: "AVAILABLE", isActive: true },
      data: { status: "ASSIGNED", condition: data.conditionAtAssignment },
    });
    if (res.count === 0) throw new UserError(`${asset.assetTag} is not available (current status: ${ASSET_STATUS_LABEL[asset.status]}).`);

    const assignment = await tx.assetAssignment.create({
      data: {
        assetId: asset.id,
        userId: employee.id,
        assignedById: user.id,
        assignedAt: isoToDbDate(data.assignedAt),
        expectedReturnDate: data.expectedReturnDate ? isoToDbDate(data.expectedReturnDate) : null,
        conditionAtAssignment: data.conditionAtAssignment,
        notes: data.notes,
      },
    });
    await tx.assetEvent.create({
      data: { assetId: asset.id, userId: user.id, type: "ASSIGNED", fromValue: "AVAILABLE", toValue: "ASSIGNED", description: `Assigned to ${employee.name} on ${formatDateOnly(data.assignedAt)}` },
    });
    if (asset.condition !== data.conditionAtAssignment) {
      await tx.assetEvent.create({
        data: {
          assetId: asset.id,
          userId: user.id,
          type: "CONDITION_CHANGED",
          fromValue: asset.condition,
          toValue: data.conditionAtAssignment,
          description: `Condition recorded as ${ASSET_CONDITION_LABEL[data.conditionAtAssignment]} at assignment`,
        },
      });
    }
    await notify(tx, employee.id, {
      type: "INFO",
      title: "Asset assigned to you",
      message: `${asset.name} (${asset.assetTag}) has been assigned to you.`,
      link: "/my-assets",
    });
    await logActivity(tx, { officeId: user.officeId, userId: user.id, action: "ASSET_ASSIGNED", entityType: "Asset", entityId: asset.id, description: `Assigned ${asset.assetTag} to ${employee.name}` });
    return { asset, employee, assignment };
  });
  refresh();
  return { message: `${result.asset.name} assigned to ${result.employee.name}.` };
}, { permission: "assets.assign" });

export const returnAssetAction = protectedAction(async (user, formData) => {
  const data = parse(returnAssetSchema, formData);

  const result = await prisma.$transaction(async (tx) => {
    const assignment = await tx.assetAssignment.findFirst({
      where: { id: data.assignmentId, asset: { officeId: user.officeId } },
      include: { asset: true, user: true },
    });
    if (!assignment) throw new UserError("Assignment not found.");
    assertCan(user, "assets.unassign", { categoryId: assignment.asset.categoryId });
    if (assignment.returnedAt) throw new UserError("This asset has already been returned.");
    const assignedISO = assignment.assignedAt.toISOString().slice(0, 10);
    if (data.returnedAt < assignedISO) throw new UserError("Return date cannot be before the assignment date.");

    const closed = await tx.assetAssignment.updateMany({
      where: { id: assignment.id, returnedAt: null },
      data: { returnedAt: isoToDbDate(data.returnedAt), conditionAtReturn: data.conditionAtReturn, returnNotes: data.returnNotes },
    });
    if (closed.count === 0) throw new UserError("This asset has already been returned.");

    const nextStatus = data.conditionAtReturn === "GOOD" ? "AVAILABLE" : "UNDER_MAINTENANCE";
    await tx.asset.update({ where: { id: assignment.assetId }, data: { status: nextStatus, condition: data.conditionAtReturn } });
    await tx.assetEvent.create({
      data: {
        assetId: assignment.assetId,
        userId: user.id,
        type: "RETURNED",
        fromValue: "ASSIGNED",
        toValue: nextStatus,
        description: `Returned by ${assignment.user.name} in ${ASSET_CONDITION_LABEL[data.conditionAtReturn]} condition${data.returnNotes ? ` — ${data.returnNotes}` : ""}`,
      },
    });
    if (assignment.asset.condition !== data.conditionAtReturn) {
      await tx.assetEvent.create({
        data: {
          assetId: assignment.assetId,
          userId: user.id,
          type: "CONDITION_CHANGED",
          fromValue: assignment.asset.condition,
          toValue: data.conditionAtReturn,
          description: `Condition changed to ${ASSET_CONDITION_LABEL[data.conditionAtReturn]} on return`,
        },
      });
    }
    await notify(tx, assignment.userId, {
      type: "INFO",
      title: "Asset return recorded",
      message: `${assignment.asset.name} (${assignment.asset.assetTag}) has been marked as returned.`,
      link: "/my-assets",
    });
    await logActivity(tx, {
      officeId: user.officeId,
      userId: user.id,
      action: "ASSET_RETURNED",
      entityType: "Asset",
      entityId: assignment.assetId,
      description: `${assignment.asset.assetTag} returned by ${assignment.user.name} (${ASSET_CONDITION_LABEL[data.conditionAtReturn]})`,
    });
    return { assignment, nextStatus };
  });
  refresh();
  return {
    message:
      result.nextStatus === "AVAILABLE"
        ? `${result.assignment.asset.name} returned and available again.`
        : `${result.assignment.asset.name} returned and moved to Under Maintenance.`,
  };
}, { permission: "assets.unassign" });

export const archiveAssetAction = protectedAction(async (user, assetId) => {
  const id = z.coerce.number().int().positive().parse(assetId);
  const asset = await prisma.asset.findFirst({ where: { id, officeId: user.officeId } });
  if (!asset) throw new UserError("Asset not found.");
  assertCan(user, "assets.delete", { categoryId: asset.categoryId });
  if (asset.status === "ASSIGNED") throw new UserError("Mark this asset as returned before archiving it.");
  await prisma.$transaction(async (tx) => {
    await tx.asset.update({ where: { id }, data: { isActive: false } });
    await tx.assetEvent.create({ data: { assetId: id, userId: user.id, type: "ARCHIVED", description: "Asset archived" } });
    await logActivity(tx, { officeId: user.officeId, userId: user.id, action: "ASSET_ARCHIVED", entityType: "Asset", entityId: id, description: `Archived asset ${asset.assetTag}` });
  });
  refresh();
  return { message: `${asset.assetTag} archived. Its history is kept.` };
}, { permission: "assets.delete" });

export const restoreAssetAction = protectedAction(async (user, assetId) => {
  const id = z.coerce.number().int().positive().parse(assetId);
  const asset = await prisma.asset.findFirst({ where: { id, officeId: user.officeId } });
  if (!asset) throw new UserError("Asset not found.");
  assertCan(user, "assets.delete", { categoryId: asset.categoryId });
  await prisma.$transaction(async (tx) => {
    await tx.asset.update({ where: { id }, data: { isActive: true } });
    await tx.assetEvent.create({ data: { assetId: id, userId: user.id, type: "RESTORED", description: "Asset restored from archive" } });
    await logActivity(tx, { officeId: user.officeId, userId: user.id, action: "ASSET_RESTORED", entityType: "Asset", entityId: id, description: `Restored asset ${asset.assetTag}` });
  });
  refresh();
  return { message: `${asset.assetTag} restored.` };
}, { permission: "assets.delete" });

/**
 * Moves an assigned asset straight from one employee to another: closes the current assignment
 * (kept in history) and opens a new one linked to it, in one transaction. The asset stays ASSIGNED.
 */
export const transferAssetAction = protectedAction(async (user, formData) => {
  const data = parse(transferAssetSchema, formData);
  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.assetAssignment.findFirst({ where: { id: data.assignmentId, asset: { officeId: user.officeId } }, include: { asset: true, user: true } });
    if (!current) throw new UserError("Assignment not found.");
    assertCan(user, "assets.transfer", { categoryId: current.asset.categoryId });
    if (current.returnedAt) throw new UserError("This asset is no longer with that employee.");
    if (!current.asset.isActive) throw new UserError("This asset is archived.");
    if (current.userId === data.toUserId) throw new UserError(`${current.user.name} already has this asset.`);
    if (data.transferredAt < current.assignedAt.toISOString().slice(0, 10)) throw new UserError("Transfer date cannot be before the assignment date.");
    const to = await tx.user.findFirst({ where: { id: data.toUserId, officeId: user.officeId, isActive: true } });
    if (!to) throw new UserError("Selected employee is not active in this office.");

    const closed = await tx.assetAssignment.updateMany({
      where: { id: current.id, returnedAt: null },
      data: { returnedAt: isoToDbDate(data.transferredAt), conditionAtReturn: data.condition, returnNotes: `Transferred to ${to.name}${data.notes ? ` — ${data.notes}` : ""}`.slice(0, 500) },
    });
    if (closed.count === 0) throw new UserError("This asset was just returned or transferred by someone else.");
    const next = await tx.assetAssignment.create({
      data: { assetId: current.assetId, userId: to.id, assignedById: user.id, assignedAt: isoToDbDate(data.transferredAt), conditionAtAssignment: data.condition, notes: data.notes, transferredFromId: current.id },
    });
    if (current.asset.condition !== data.condition) {
      await tx.asset.update({ where: { id: current.assetId }, data: { condition: data.condition } });
      await tx.assetEvent.create({ data: { assetId: current.assetId, userId: user.id, type: "CONDITION_CHANGED", fromValue: current.asset.condition, toValue: data.condition, description: `Condition recorded as ${ASSET_CONDITION_LABEL[data.condition]} at transfer` } });
    }
    await tx.assetEvent.create({
      data: { assetId: current.assetId, userId: user.id, type: "TRANSFERRED", fromValue: String(current.userId), toValue: String(to.id), description: `Transferred from ${current.user.name} to ${to.name} on ${formatDateOnly(data.transferredAt)}`.slice(0, 500) },
    });
    const label = `${current.asset.name} (${current.asset.assetTag})`;
    await notify(tx, to.id, { type: "INFO", title: "Asset assigned to you", message: `${label} was transferred to you from ${current.user.name}.`, link: "/my-assets" });
    await notify(tx, current.userId, { type: "INFO", title: "Asset transferred", message: `${label} was transferred to ${to.name}.`, link: "/my-assets" });
    await logActivity(tx, { officeId: user.officeId, userId: user.id, action: "ASSET_TRANSFERRED", entityType: "Asset", entityId: current.assetId, description: `Transferred ${current.asset.assetTag} from ${current.user.name} to ${to.name}` });
    return { asset: current.asset, to, next };
  });
  refresh();
  return { message: `${result.asset.name} transferred to ${result.to.name}.` };
}, { permission: "assets.transfer" });

// ─────────────── Categories (office Admin) ───────────────

async function assertAssetCategoryFree(officeId, name, exceptId) {
  const clash = await prisma.assetCategory.findFirst({ where: { officeId, name: { equals: name, mode: "insensitive" }, NOT: exceptId ? { id: exceptId } : undefined } });
  if (clash) throw new UserError(`A category named "${clash.name}" already exists.`);
}

export const createAssetCategoryAction = protectedAction(async (user, formData) => {
  const data = parse(assetCategorySchema, formData);
  await assertAssetCategoryFree(user.officeId, data.name);
  await prisma.$transaction(async (tx) => {
    const c = await tx.assetCategory.create({ data: { ...data, officeId: user.officeId } });
    await logActivity(tx, { officeId: user.officeId, userId: user.id, action: "ASSET_CATEGORY_CREATED", entityType: "AssetCategory", entityId: c.id, description: `Asset category ${c.name} created` });
  });
  refresh();
  return { message: `Category ${data.name} created.` };
}, { access: "OFFICE_ADMIN" });

export const updateAssetCategoryAction = protectedAction(async (user, categoryId, formData) => {
  const id = idSchema.parse(categoryId);
  const data = parse(assetCategorySchema, formData);
  const current = await prisma.assetCategory.findFirst({ where: { id, officeId: user.officeId } });
  if (!current) throw new UserError("Category not found.");
  await assertAssetCategoryFree(user.officeId, data.name, id);
  if (current.assignable && !data.assignable) {
    const open = await prisma.assetAssignment.count({ where: { returnedAt: null, asset: { categoryId: id } } });
    if (open) throw new UserError(`${open} asset(s) in ${current.name} are assigned to people. Return them before making the category location-only.`);
  }
  await prisma.$transaction(async (tx) => {
    await tx.assetCategory.update({ where: { id }, data });
    await logActivity(tx, { officeId: user.officeId, userId: user.id, action: "ASSET_CATEGORY_UPDATED", entityType: "AssetCategory", entityId: id, description: `Asset category ${data.name} updated` });
  });
  refresh();
  return { message: "Category saved." };
}, { access: "OFFICE_ADMIN" });

export const setAssetCategoryActiveAction = protectedAction(async (user, categoryId, active) => {
  const id = idSchema.parse(categoryId);
  const isActive = z.boolean().parse(active);
  const current = await prisma.assetCategory.findFirst({ where: { id, officeId: user.officeId }, include: { _count: { select: { assets: { where: { isActive: true } } } } } });
  if (!current) throw new UserError("Category not found.");
  if (!isActive && current._count.assets) throw new UserError(`${current.name} still has ${current._count.assets} active asset(s). Archive or move them first.`);
  await prisma.$transaction(async (tx) => {
    await tx.assetCategory.update({ where: { id }, data: { isActive } });
    await logActivity(tx, { officeId: user.officeId, userId: user.id, action: isActive ? "ASSET_CATEGORY_ACTIVATED" : "ASSET_CATEGORY_DEACTIVATED", entityType: "AssetCategory", entityId: id, description: `Asset category ${current.name} ${isActive ? "activated" : "deactivated"}` });
  });
  refresh();
  return { message: isActive ? `${current.name} is active again.` : `${current.name} deactivated.` };
}, { access: "OFFICE_ADMIN" });
