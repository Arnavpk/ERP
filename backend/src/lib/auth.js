import { prisma } from "./prisma.js";
import { readSession } from "./session.js";
import { perRequest } from "./request-context.js";
import { accessProblem, canAny, isSuperAdmin, isOfficeAdmin, isOfficeMember, resolveAccess } from "@oms/shared/access.mjs";
import { redirect } from "./http-errors.js";

export * from "@oms/shared/access.mjs";

// ─────────────────────────────── Central authorization ───────────────────────────────
//
// Every view, action and API route goes through these helpers. Nothing relies on the UI
// hiding a button.
//
//   SUPER_ADMIN  whole application (organization settings, admins, org-wide reports, audit).
//                Has no office, so holds no office permissions and never sees office screens.
//   ADMIN        every permission, but only inside the office of their active AdminAssignment.
//   USER         the union of the permissions of their active custom roles, inside their office,
//                optionally limited to some inventory / asset categories per role.
//
// Every office-scoped query must filter by `user.officeId`.

const userSelect = {
  id: true,
  name: true,
  email: true,
  systemRole: true,
  department: true,
  phone: true,
  isActive: true,
  sessionVersion: true,
  officeId: true,
  office: {
    select: {
      id: true,
      name: true,
      isActive: true,
      location: { select: { id: true, name: true, isActive: true, brand: { select: { id: true, name: true, isActive: true } } } },
    },
  },
  adminAssignments: { where: { isActive: true }, select: { officeId: true } },
  customRoles: {
    where: { role: { isActive: true } },
    select: {
      role: {
        select: {
          id: true,
          name: true,
          officeId: true,
          permissions: { where: { permission: { isActive: true } }, select: { permission: { select: { key: true } } } },
          inventoryCategories: { select: { categoryId: true } },
          assetCategories: { select: { categoryId: true } },
        },
      },
    },
  },
};

/**
 * The signed-in user, re-checked against the database on every request so deactivation, role and
 * permission changes, password resets and admin reassignment take effect immediately.
 */
export function getCurrentUser() {
  return perRequest("currentUser", async () => {
    const session = await readSession();
    if (!session) return null;
    const user = await prisma.user.findUnique({ where: { id: session.userId }, select: userSelect });
    if (!user || user.sessionVersion !== session.sessionVersion || accessProblem(user)) return null;
    return resolveAccess(user);
  });
}

// ─── View guards: throw a redirect that the frontend follows (see http-errors.js) ───

/** Signed in at all. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireSuperAdmin() {
  const user = await requireUser();
  if (!isSuperAdmin(user)) redirect("/dashboard?denied=1");
  return user;
}

/** Belongs to an office (Admin or user). Super Admins are sent to their dashboard. */
export async function requireOfficeMember() {
  const user = await requireUser();
  if (!isOfficeMember(user)) redirect("/dashboard");
  return user;
}

export async function requireOfficeAdmin() {
  const user = await requireUser();
  if (!isOfficeAdmin(user)) redirect("/dashboard?denied=1");
  return user;
}

/** Holds at least one of the permissions. */
export async function requirePermission(...keys) {
  const user = await requireUser();
  if (!canAny(user, keys)) redirect(isSuperAdmin(user) ? "/dashboard" : "/dashboard?denied=1");
  return user;
}
