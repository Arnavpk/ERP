"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parse, protectedAction, UserError } from "@/lib/action";
import { grantProblem } from "@/lib/auth";
import { ALL_PERMISSION_KEYS } from "@/lib/permissions.mjs";
import { roleInclude, roleShape } from "@/lib/roles";
import { roleInput, roleSchema } from "@/lib/validation";
import { logActivity } from "@/lib/notify";

// Custom roles: made by each office's Admin (or anyone granted roles.manage) for their own office.
// A role is a named set of permissions, optionally limited to some inventory / asset categories.
// Nothing about role names is hardcoded; access is always decided by the permissions.

const MANAGE = { permission: "roles.manage" };
const idSchema = z.coerce.number().int().positive();
const KNOWN = new Set(ALL_PERMISSION_KEYS);

/** Validates the form against the office: known permissions, own-office categories, no escalation. */
async function readRole(actor, formData) {
  const data = parse(roleSchema, roleInput(formData));
  const unknown = data.permissions.find((k) => !KNOWN.has(k));
  if (unknown) throw new UserError(`Unknown permission: ${unknown}`);
  if (!data.permissions.length) throw new UserError("Pick at least one permission.");

  // Category limits only mean something when the role has permissions in that module.
  if (!data.permissions.some((k) => k.startsWith("inventory."))) data.inventoryCategoryIds = [];
  if (!data.permissions.some((k) => k.startsWith("assets."))) data.assetCategoryIds = [];
  const [inv, assets] = await Promise.all([
    prisma.inventoryCategory.count({ where: { id: { in: data.inventoryCategoryIds }, officeId: actor.officeId } }),
    prisma.assetCategory.count({ where: { id: { in: data.assetCategoryIds }, officeId: actor.officeId } }),
  ]);
  if (inv !== data.inventoryCategoryIds.length || assets !== data.assetCategoryIds.length) throw new UserError("One of the selected categories doesn't belong to your office.");

  const problem = grantProblem(actor, { name: data.name, permissionKeys: data.permissions, inventoryCategoryIds: data.inventoryCategoryIds, assetCategoryIds: data.assetCategoryIds });
  if (problem) throw new UserError(`You can't save this role: ${problem}`);
  return data;
}

async function assertNameFree(officeId, name, exceptId) {
  const clash = await prisma.customRole.findFirst({ where: { officeId, name: { equals: name, mode: "insensitive" }, NOT: exceptId ? { id: exceptId } : undefined } });
  if (clash) throw new UserError(`Your office already has a role named "${clash.name}".`);
}

async function ownRole(actor, id) {
  const role = await prisma.customRole.findFirst({ where: { id, officeId: actor.officeId }, include: { ...roleInclude, _count: { select: { users: true } } } });
  if (!role) throw new UserError("Role not found.");
  // A non-Admin can only change roles they could have created themselves.
  const problem = grantProblem(actor, roleShape(role));
  if (problem) throw new UserError(`You can't change this role: ${problem}`);
  return role;
}

async function writeLinks(tx, roleId, data) {
  const perms = await tx.permission.findMany({ where: { key: { in: data.permissions }, isActive: true }, select: { id: true } });
  await tx.rolePermission.deleteMany({ where: { roleId } });
  await tx.roleInventoryCategory.deleteMany({ where: { roleId } });
  await tx.roleAssetCategory.deleteMany({ where: { roleId } });
  await tx.rolePermission.createMany({ data: perms.map((p) => ({ roleId, permissionId: p.id })) });
  await tx.roleInventoryCategory.createMany({ data: data.inventoryCategoryIds.map((categoryId) => ({ roleId, categoryId })) });
  await tx.roleAssetCategory.createMany({ data: data.assetCategoryIds.map((categoryId) => ({ roleId, categoryId })) });
}

const summary = (d) => `${d.permissions.length} permission(s)${d.inventoryCategoryIds.length ? `, ${d.inventoryCategoryIds.length} inventory categor${d.inventoryCategoryIds.length === 1 ? "y" : "ies"}` : ""}${d.assetCategoryIds.length ? `, ${d.assetCategoryIds.length} asset categor${d.assetCategoryIds.length === 1 ? "y" : "ies"}` : ""}`;

function refresh() {
  revalidatePath("/", "layout");
}

export const createRoleAction = protectedAction(async (actor, formData) => {
  const data = await readRole(actor, formData);
  await assertNameFree(actor.officeId, data.name);
  const role = await prisma.$transaction(async (tx) => {
    const created = await tx.customRole.create({ data: { officeId: actor.officeId, name: data.name, description: data.description, createdById: actor.id } });
    await writeLinks(tx, created.id, data);
    await logActivity(tx, { officeId: actor.officeId, userId: actor.id, action: "ROLE_CREATED", entityType: "CustomRole", entityId: created.id, description: `Role ${data.name} created (${summary(data)})` });
    return created;
  });
  refresh();
  return { message: `Role "${role.name}" created. Assign it to people under Employees.` };
}, MANAGE);

export const updateRoleAction = protectedAction(async (actor, roleId, formData) => {
  const id = idSchema.parse(roleId);
  await ownRole(actor, id);
  const data = await readRole(actor, formData);
  await assertNameFree(actor.officeId, data.name, id);
  await prisma.$transaction(async (tx) => {
    await tx.customRole.update({ where: { id }, data: { name: data.name, description: data.description } });
    await writeLinks(tx, id, data);
    await logActivity(tx, { officeId: actor.officeId, userId: actor.id, action: "ROLE_UPDATED", entityType: "CustomRole", entityId: id, description: `Role ${data.name} updated (${summary(data)})` });
  });
  refresh();
  return { message: "Role saved. Changes apply to its people right away." };
}, MANAGE);

/** Inactive roles stay assigned but grant nothing until re-activated. */
export const setRoleActiveAction = protectedAction(async (actor, roleId, active) => {
  const id = idSchema.parse(roleId);
  const isActive = z.boolean().parse(active);
  const role = await ownRole(actor, id);
  await prisma.$transaction(async (tx) => {
    await tx.customRole.update({ where: { id }, data: { isActive } });
    await logActivity(tx, { officeId: actor.officeId, userId: actor.id, action: isActive ? "ROLE_ACTIVATED" : "ROLE_DEACTIVATED", entityType: "CustomRole", entityId: id, description: `Role ${role.name} ${isActive ? "activated" : "deactivated"}` });
  });
  refresh();
  return { message: isActive ? `"${role.name}" is active again.` : `"${role.name}" deactivated. Its ${role._count.users} person(s) lose its permissions until you activate it again.` };
}, MANAGE);

/** Only roles nobody has can be deleted; otherwise deactivate them (keeps the history readable). */
export const deleteRoleAction = protectedAction(async (actor, roleId) => {
  const id = idSchema.parse(roleId);
  const role = await ownRole(actor, id);
  if (role._count.users > 0) throw new UserError(`"${role.name}" is assigned to ${role._count.users} person(s). Remove it from them or deactivate it instead.`);
  await prisma.$transaction(async (tx) => {
    await tx.customRole.delete({ where: { id } });
    await logActivity(tx, { officeId: actor.officeId, userId: actor.id, action: "ROLE_DELETED", entityType: "CustomRole", entityId: id, description: `Role ${role.name} deleted` });
  });
  refresh();
  return { message: `Role "${role.name}" deleted.` };
}, MANAGE);
