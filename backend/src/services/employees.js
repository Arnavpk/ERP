import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { parse, protectedAction, UserError } from "../lib/action.js";
import { can, grantProblem, isOfficeAdmin } from "../lib/auth.js";
import { roleShape } from "../lib/roles.js";
import { employeeSchema, newEmployeeSchema, profileSchema, resetPasswordSchema } from "../lib/validation.js";
import { isoToDbDate } from "@oms/shared/dates.js";
import { logActivity, notify } from "../lib/notify.js";
import { deleteAccount } from "../lib/delete-account.js";
import { configForOffice, sendEmail } from "../lib/communication.js";
import { buildLoginEmail } from "../lib/login-email.mjs";

const idSchema = z.coerce.number().int().positive();


/**
 * A regular user (systemRole USER) of the actor's own office. Admins and Super Admins can never be
 * changed from here, and nobody can change their own account, roles or status here.
 */
async function getManageable(actor, id) {
  const user = await prisma.user.findFirst({ where: { id, officeId: actor.officeId, deletedAt: null } });
  if (!user) throw new UserError("Employee not found.");
  if (user.id === actor.id) throw new UserError("You can't change your own account here. Use Account instead.");
  if (user.systemRole !== "USER") throw new UserError("Admin accounts are managed by the Super Admin.");
  return user;
}

/** Profile fields from the form; null when the form has no profile section. */
function readProfile(formData) {
  if (formData.get("profileSubmitted") !== "1") return null;
  const p = parse(profileSchema, formData);
  return { ...p, dateOfJoining: p.dateOfJoining ? isoToDbDate(p.dateOfJoining) : null };
}

async function assertCodeFree(officeId, code, exceptUserId) {
  if (!code) return;
  const clash = await prisma.userProfile.findFirst({ where: { employeeCode: { equals: code, mode: "insensitive" }, user: { officeId }, NOT: exceptUserId ? { userId: exceptUserId } : undefined }, include: { user: true } });
  if (clash) throw new UserError(`Employee code ${code} is already used by ${clash.user.name}.`);
}

async function assertEmailFree(email, exceptId) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.id !== exceptId) throw new UserError("Another account already uses this email.");
}

/**
 * Validates the custom roles chosen in the form. Roles must be active and belong to the actor's office.
 * Only the office Admin, or a user with roles.manage, may assign roles; a non-Admin may only hand out
 * roles whose permissions they hold themselves (no privilege escalation).
 */
async function resolveRoles(actor, roleIds) {
  const ids = [...new Set(roleIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  if (!ids.length) return [];
  if (!isOfficeAdmin(actor) && !can(actor, "roles.manage")) throw new UserError("You do not have permission to assign roles.");
  const roles = await prisma.customRole.findMany({
    where: { id: { in: ids }, officeId: actor.officeId, isActive: true },
    include: { permissions: { include: { permission: true } }, inventoryCategories: true, assetCategories: true },
  });
  if (roles.length !== ids.length) throw new UserError("One of the selected roles no longer exists.");
  for (const r of roles) {
    const problem = grantProblem(actor, roleShape(r));
    if (problem) throw new UserError(`You can't assign this role: ${problem}`);
  }
  return roles;
}

/**
 * Emails a new employee their login details through their location's own SMTP account.
 * The account already exists by now, so a problem here is reported, never thrown.
 * Returns "SENT", "NO_SMTP" or "FAILED".
 */
async function emailLoginDetails(actor, user, password) {
  try {
    const cfg = await configForOffice("smtp", actor.officeId, { locationOnly: true });
    if (!cfg) return "NO_SMTP";
    const office = await prisma.office.findUnique({ where: { id: actor.officeId }, select: { name: true } });
    const mail = buildLoginEmail({ name: user.name, email: user.email, password, officeName: office.name, appUrl: process.env.APP_URL });
    const result = await sendEmail(cfg, { ...mail, to: user.email, officeId: actor.officeId, recipientUserId: user.id, triggeredById: actor.id, templateKey: "employee-login" });
    return result.ok ? "SENT" : "FAILED";
  } catch (e) {
    console.error("[login email]", e);
    return "FAILED";
  }
}

export const createEmployeeAction = protectedAction(async (actor, formData) => {
  const data = parse(newEmployeeSchema, formData);
  const profile = readProfile(formData);
  const roles = await resolveRoles(actor, formData.getAll("roleIds"));
  await assertEmailFree(data.email);
  await assertCodeFree(actor.officeId, profile?.employeeCode);
  const { password, ...rest } = data;
  const user = await prisma.$transaction(async (tx) => {
    // Always a regular user of the actor's office: Admins are created only by the Super Admin.
    const created = await tx.user.create({
      data: {
        ...rest,
        systemRole: "USER",
        officeId: actor.officeId,
        passwordHash: await bcrypt.hash(password, 12),
        customRoles: { create: roles.map((r) => ({ roleId: r.id, assignedById: actor.id })) },
        ...(profile ? { profile: { create: profile } } : {}),
      },
    });
    await notify(tx, created.id, {
      type: "INFO",
      title: `Welcome, ${created.name.split(" ")[0]}!`,
      message: roles.length ? `You have been given: ${roles.map((r) => r.name).join(", ")}.` : "Your account is ready. Your admin will give you access to the modules you need.",
      link: "/dashboard",
    });
    await logActivity(tx, {
      officeId: actor.officeId,
      userId: actor.id,
      action: "EMPLOYEE_CREATED",
      entityType: "User",
      entityId: created.id,
      description: `Added ${created.name} (${created.email})${roles.length ? ` with roles ${roles.map((r) => r.name).join(", ")}` : ""}`,
    });
    return created;
  });
  const shareYourself = "Share their email and password with them.";
  if (formData.get("sendLoginEmail") !== "1") return { message: `${user.name} added. ${shareYourself}` };
  // Outside the transaction: a slow or failing mail server must not undo the new account.
  const sent = await emailLoginDetails(actor, user, password);
  if (sent === "SENT") return { message: `${user.name} added. Login details emailed to ${user.email}.` };
  if (sent === "NO_SMTP") return { warning: `${user.name} added, but no email was sent: this location has no SMTP account. ${shareYourself}` };
  return { warning: `${user.name} added, but the login email could not be sent. ${shareYourself} The Super Admin can see the reason in Communication settings.` };
}, { permission: "employees.create" });

export const updateEmployeeAction = protectedAction(async (actor, employeeId, formData) => {
  const id = idSchema.parse(employeeId);
  const data = parse(employeeSchema, formData);
  const target = await getManageable(actor, id);
  const profile = readProfile(formData);
  await assertEmailFree(data.email, id);
  await assertCodeFree(actor.officeId, profile?.employeeCode, id);
  // The roles section is only in the form for people allowed to change roles.
  const changeRoles = formData.get("rolesSubmitted") === "1";
  const roles = changeRoles ? await resolveRoles(actor, formData.getAll("roleIds")) : null;
  if (changeRoles && !isOfficeAdmin(actor)) {
    // A non-Admin may not take away roles that grant permissions they don't hold either.
    const current = await prisma.userCustomRole.findMany({ where: { userId: id }, include: { role: { include: { permissions: { include: { permission: true } }, inventoryCategories: true, assetCategories: true } } } });
    const keep = new Set(roles.map((r) => r.id));
    for (const c of current) {
      if (!keep.has(c.roleId) && grantProblem(actor, roleShape(c.role))) {
        throw new UserError(`You can't remove "${c.role.name}": it includes access you don't have.`);
      }
    }
  }
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data });
    if (profile) await tx.userProfile.upsert({ where: { userId: id }, update: profile, create: { userId: id, ...profile } });
    if (roles) {
      await tx.userCustomRole.deleteMany({ where: { userId: id, roleId: { notIn: roles.map((r) => r.id) } } });
      for (const r of roles) {
        await tx.userCustomRole.upsert({ where: { userId_roleId: { userId: id, roleId: r.id } }, update: {}, create: { userId: id, roleId: r.id, assignedById: actor.id } });
      }
    }
    await logActivity(tx, {
      officeId: actor.officeId,
      userId: actor.id,
      action: "EMPLOYEE_UPDATED",
      entityType: "User",
      entityId: id,
      description: `Updated ${data.name}${roles ? ` (roles: ${roles.map((r) => r.name).join(", ") || "none"})` : ""}`,
    });
  });
  return { message: target.name === data.name ? "Details updated." : `${data.name} updated.` };
}, { permission: "employees.edit" });

export const resetEmployeePasswordAction = protectedAction(async (admin, employeeId, formData) => {
  const id = idSchema.parse(employeeId);
  const { password } = parse(resetPasswordSchema, formData);
  const user = await getManageable(admin, id);
  await prisma.$transaction(async (tx) => {
    // Bumping sessionVersion signs the person out on every device.
    await tx.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(password, 12), sessionVersion: { increment: 1 } } });
    await logActivity(tx, { officeId: admin.officeId, userId: admin.id, action: "PASSWORD_RESET", entityType: "User", entityId: id, description: `Reset password for ${user.name}` });
  });
  return { message: `Password reset for ${user.name}. They have been signed out everywhere.` };
}, { permission: "employees.edit" });

/** Deactivate instead of delete: history (usage, bookings, assignments, trips) must stay intact. */
export const setEmployeeActiveAction = protectedAction(async (admin, employeeId, active) => {
  const id = idSchema.parse(employeeId);
  const isActive = z.boolean().parse(active);
  const user = await getManageable(admin, id);
  if (!isActive) {
    const openAssets = await prisma.assetAssignment.count({ where: { userId: id, returnedAt: null } });
    if (openAssets > 0) throw new UserError(`${user.name} still has ${openAssets} asset(s) assigned. Mark them as returned first.`);
  }
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { isActive, ...(isActive ? {} : { sessionVersion: { increment: 1 } }) } });
    if (!isActive) {
      // Open requests from a deactivated person are withdrawn.
      await tx.meetingRoomBooking.updateMany({ where: { userId: id, status: "PENDING" }, data: { status: "CANCELLED", cancellationReason: "Employee account deactivated" } });
      await tx.carRequest.updateMany({ where: { userId: id, status: "PENDING" }, data: { status: "CANCELLED", cancellationReason: "Employee account deactivated" } });
    }
    await logActivity(tx, {
      officeId: admin.officeId,
      userId: admin.id,
      action: isActive ? "EMPLOYEE_ACTIVATED" : "EMPLOYEE_DEACTIVATED",
      entityType: "User",
      entityId: id,
      description: `${isActive ? "Re-activated" : "Deactivated"} ${user.name}`,
    });
  });
  return { message: isActive ? `${user.name} can sign in again.` : `${user.name} has been deactivated and signed out.` };
}, { permission: "employees.deactivate" });

/** Permanent, so only the office's Admin can do it: no custom role includes this. */
export const deleteEmployeeAction = protectedAction(async (admin, employeeId) => {
  const id = idSchema.parse(employeeId);
  const user = await getManageable(admin, id);
  await prisma.$transaction(async (tx) => {
    await deleteAccount(tx, id);
    await logActivity(tx, { officeId: admin.officeId, userId: admin.id, action: "EMPLOYEE_DELETED", entityType: "User", entityId: id, description: `Deleted ${user.name}` });
  });
  return { message: `${user.name} has been deleted.` };
}, { access: "OFFICE_ADMIN" });
