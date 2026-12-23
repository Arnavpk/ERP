import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { parse, protectedAction, UserError } from "../lib/action.js";
import { adminAccountSchema, assignmentSchema, newAdminSchema, passwordSchema } from "../lib/validation.js";
import { logActivity, notify } from "../lib/notify.js";
import { deleteAccount } from "../lib/delete-account.js";

// Admin accounts and Admin Assignment (Super Admin only).
//
// Rules, all enforced here and backed by the database:
//   * only the Super Admin creates Admin accounts (systemRole ADMIN);
//   * an office has at most one active Admin and an Admin at most one active office
//     (partial unique indexes AdminAssignment_one_active_per_office / _per_user);
//   * only an active brand + location + office can receive a new assignment;
//   * ending an assignment keeps it as history and signs the Admin out (they can't sign in
//     again until they are assigned to an office).

const SUPER = { access: "SUPER_ADMIN" };
const idSchema = z.coerce.number().int().positive();


async function assertEmailFree(db, email, exceptId) {
  const user = await db.user.findUnique({ where: { email } });
  if (user && user.id !== exceptId) throw new UserError("Another account already uses this email.");
}

/** The office, checked to be able to receive an Admin right now. */
async function assignableOffice(db, officeId) {
  const office = await db.office.findUnique({ where: { id: officeId }, include: { location: { include: { brand: true } } } });
  if (!office) throw new UserError("Office not found.");
  if (!office.location) throw new UserError(`${office.name} is not under a brand and location yet.`);
  if (!office.location.brand.isActive) throw new UserError(`${office.location.brand.name} is inactive, so its offices can't get a new Admin.`);
  if (!office.location.isActive) throw new UserError(`${office.location.name} is inactive, so its offices can't get a new Admin.`);
  if (!office.isActive) throw new UserError(`${office.name} is inactive. Activate it before assigning an Admin.`);
  return office;
}

const scopeName = (office) => `${office.location.brand.name} · ${office.location.name} · ${office.name}`;

async function endAssignment(tx, actor, assignment, reason) {
  await tx.adminAssignment.update({ where: { id: assignment.id }, data: { isActive: false, endedAt: new Date(), endedById: actor.id } });
  // Signs them out everywhere; sign-in is refused while they have no active assignment.
  await tx.user.update({ where: { id: assignment.userId }, data: { sessionVersion: { increment: 1 } } });
  await logActivity(tx, {
    officeId: assignment.officeId,
    userId: actor.id,
    action: "ADMIN_UNASSIGNED",
    entityType: "AdminAssignment",
    entityId: assignment.id,
    description: `${assignment.user.name} is no longer Admin of ${assignment.office.name}${reason ? ` (${reason})` : ""}`,
  });
}

/**
 * Assigns an Admin to Brand + Location + Office: either an existing Admin who has no office right
 * now, or a new Admin account created here. With `replace`, the office's current Admin is unassigned
 * in the same transaction.
 */
export const assignAdminAction = protectedAction(async (actor, formData) => {
  const data = parse(assignmentSchema, formData);
  const account = data.mode === "new" ? parse(newAdminSchema, formData) : null;

  const result = await prisma.$transaction(async (tx) => {
    // Lock the office row so two Super Admins can't assign at the same moment.
    await tx.$queryRaw`SELECT id FROM "Office" WHERE id = ${data.officeId} FOR UPDATE`;
    const office = await assignableOffice(tx, data.officeId);

    const current = await tx.adminAssignment.findFirst({ where: { officeId: office.id, isActive: true }, include: { user: true, office: true } });
    if (current && !data.replace) {
      throw new UserError(`${office.name} already has an Admin (${current.user.name}). Only one Admin can be assigned to an office. Tick "Replace" to change it.`);
    }

    let admin;
    if (account) {
      await assertEmailFree(tx, account.email);
      admin = await tx.user.create({
        data: { officeId: office.id, systemRole: "ADMIN", name: account.name, email: account.email, phone: account.phone, passwordHash: await bcrypt.hash(account.password, 12) },
      });
      await logActivity(tx, { officeId: office.id, userId: actor.id, action: "ADMIN_CREATED", entityType: "User", entityId: admin.id, description: `Admin account created for ${admin.name} (${admin.email})` });
    } else {
      admin = await tx.user.findUnique({ where: { id: data.userId }, include: { adminAssignments: { where: { isActive: true }, include: { office: true } } } });
      if (!admin || admin.systemRole !== "ADMIN" || admin.deletedAt) throw new UserError("Admin not found.");
      if (!admin.isActive) throw new UserError(`${admin.name}'s account is deactivated. Re-activate it under Admin management first.`);
      if (current?.userId === admin.id) throw new UserError(`${admin.name} is already the Admin of ${office.name}.`);
      if (admin.adminAssignments.length) {
        throw new UserError(`${admin.name} is already the Admin of ${admin.adminAssignments[0].office.name}. Unassign them there first.`);
      }
    }

    if (current) await endAssignment(tx, actor, current, `replaced by ${admin.name}`);

    // The Admin's office follows the assignment.
    if (admin.officeId !== office.id) {
      await tx.user.update({ where: { id: admin.id }, data: { officeId: office.id, sessionVersion: { increment: 1 } } });
    }
    const assignment = await tx.adminAssignment.create({ data: { officeId: office.id, userId: admin.id, assignedById: actor.id, note: data.note } });
    await notify(tx, admin.id, { type: "INFO", title: `You are the Admin of ${office.name}`, message: `${scopeName(office)}. Start by adding your employees and their roles.`, link: "/employees" });
    await logActivity(tx, { officeId: office.id, userId: actor.id, action: "ADMIN_ASSIGNED", entityType: "AdminAssignment", entityId: assignment.id, description: `${admin.name} assigned as Admin of ${scopeName(office)}` });
    return { admin, office };
  }, { timeout: 20000 });

  return { message: `${result.admin.name} is now the Admin of ${result.office.name}.` };
}, SUPER);

export const endAdminAssignmentAction = protectedAction(async (actor, assignmentId) => {
  const id = idSchema.parse(assignmentId);
  const assignment = await prisma.adminAssignment.findUnique({ where: { id }, include: { user: true, office: true } });
  if (!assignment || !assignment.isActive) throw new UserError("This assignment has already ended.");
  await prisma.$transaction((tx) => endAssignment(tx, actor, assignment));
  return { message: `${assignment.user.name} is no longer the Admin of ${assignment.office.name}. Assign a new Admin so the office can be managed.` };
}, SUPER);

// ─────────────── Admin management ───────────────

async function findAdmin(id) {
  const admin = await prisma.user.findUnique({ where: { id }, include: { adminAssignments: { where: { isActive: true }, include: { user: true, office: true } } } });
  if (!admin || admin.systemRole !== "ADMIN" || admin.deletedAt) throw new UserError("Admin not found.");
  return admin;
}

export const updateAdminAction = protectedAction(async (actor, userId, formData) => {
  const id = idSchema.parse(userId);
  const data = parse(adminAccountSchema, formData);
  const admin = await findAdmin(id);
  await assertEmailFree(prisma, data.email, id);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data });
    await logActivity(tx, { officeId: admin.officeId, userId: actor.id, action: "ADMIN_UPDATED", entityType: "User", entityId: id, description: `Admin ${data.name} updated` });
  });
  return { message: "Admin updated." };
}, SUPER);

export const resetAdminPasswordAction = protectedAction(async (actor, userId, formData) => {
  const id = idSchema.parse(userId);
  const password = passwordSchema.parse(formData.get("password"));
  const admin = await findAdmin(id);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(password, 12), sessionVersion: { increment: 1 } } });
    await logActivity(tx, { officeId: admin.officeId, userId: actor.id, action: "PASSWORD_RESET", entityType: "User", entityId: id, description: `Super Admin reset the password of Admin ${admin.name}` });
  });
  return { message: `Password reset for ${admin.name}. They have been signed out everywhere.` };
}, SUPER);

/** Deactivating an Admin also ends their assignment, so the office can get a new Admin. */
export const setAdminActiveAction = protectedAction(async (actor, userId, active) => {
  const id = idSchema.parse(userId);
  const isActive = z.boolean().parse(active);
  const admin = await findAdmin(id);
  await prisma.$transaction(async (tx) => {
    if (!isActive) for (const a of admin.adminAssignments) await endAssignment(tx, actor, a, "account deactivated");
    await tx.user.update({ where: { id }, data: { isActive, sessionVersion: { increment: 1 } } });
    await logActivity(tx, { officeId: admin.officeId, userId: actor.id, action: isActive ? "ADMIN_ACTIVATED" : "ADMIN_DEACTIVATED", entityType: "User", entityId: id, description: `Admin ${admin.name} ${isActive ? "re-activated" : "deactivated"}` });
  });
  return {
    message: isActive
      ? `${admin.name} re-activated. Assign them to an office so they can sign in.`
      : `${admin.name} deactivated${admin.adminAssignments.length ? ` and unassigned from ${admin.adminAssignments[0].office.name}` : ""}.`,
  };
}, SUPER);

/** Permanent. Also ends the Admin's assignment, so the office can get a new Admin. */
export const deleteAdminAction = protectedAction(async (actor, userId) => {
  const id = idSchema.parse(userId);
  const admin = await findAdmin(id);
  await prisma.$transaction(async (tx) => {
    for (const a of admin.adminAssignments) await endAssignment(tx, actor, a, "account deleted");
    await deleteAccount(tx, id);
    await logActivity(tx, { officeId: admin.officeId, userId: actor.id, action: "ADMIN_DELETED", entityType: "User", entityId: id, description: `Admin ${admin.name} deleted` });
  });
  const office = admin.adminAssignments[0]?.office.name;
  return { message: `${admin.name} has been deleted.${office ? ` ${office} has no Admin now: assign a new one.` : ""}` };
}, SUPER);
