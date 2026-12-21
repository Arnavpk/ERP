// Pure access rules (no database, no Next.js) so they can be unit-tested. lib/auth.js re-exports them.
import { ALL_PERMISSION_KEYS, PERMISSION_MODULES } from "./permissions.mjs";

const CATEGORY_MODULES = new Set(PERMISSION_MODULES.filter((m) => m.categoryScoped).map((m) => m.module));


/**
 * Why a user who exists cannot use the app right now (null = they can).
 * Shared by sign-in (to show the reason) and every request (to sign them out).
 */
export function accessProblem(user) {
  if (!user.isActive) return "Your account has been deactivated. Please contact your administrator.";
  if (user.systemRole === "SUPER_ADMIN") return null;
  if (!user.office) return "Your account is not linked to an office. Please contact your administrator.";
  if (!user.office.isActive) return "Your office has been deactivated. Please contact your administrator.";
  if (user.office.location && !user.office.location.isActive) return "Your location has been deactivated. Please contact your administrator.";
  if (user.office.location && !user.office.location.brand.isActive) return "Your brand has been deactivated. Please contact your administrator.";
  if (user.systemRole === "ADMIN" && !user.adminAssignments.some((a) => a.officeId === user.officeId)) {
    return "You are no longer the admin of an office. Please contact the Super Admin.";
  }
  return null;
}

/** Turns the database row into the request's user: permissions resolved once, per request. */
export function resolveAccess(user) {
  const permissions = new Set();
  // key → Set of allowed category ids, or null for "every category"
  const categoryLimits = new Map();
  const roleNames = [];

  if (user.systemRole === "ADMIN") {
    for (const k of ALL_PERMISSION_KEYS) permissions.add(k);
  } else if (user.systemRole === "USER") {
    for (const { role } of user.customRoles) {
      if (role.officeId !== user.officeId) continue; // a role from another office never applies
      roleNames.push(role.name);
      for (const { permission } of role.permissions) {
        const key = permission.key;
        permissions.add(key);
        const module = key.split(".")[0];
        if (!CATEGORY_MODULES.has(module)) continue;
        const cats = module === "inventory" ? role.inventoryCategories : role.assetCategories;
        if (!cats.length) categoryLimits.set(key, null);
        else if (categoryLimits.get(key) !== null) {
          const set = categoryLimits.get(key) || new Set();
          for (const c of cats) set.add(c.categoryId);
          categoryLimits.set(key, set);
        }
      }
    }
  }

  const { adminAssignments, customRoles, ...rest } = user;
  return { ...rest, permissions, categoryLimits, roleNames };
}

export const isSuperAdmin = (user) => user?.systemRole === "SUPER_ADMIN";
/** The office's Admin (holds every permission inside their office). */
export const isOfficeAdmin = (user) => user?.systemRole === "ADMIN" && !!user.officeId;
/** Admin or user: belongs to an office and works with its data. */
export const isOfficeMember = (user) => !!user && user.systemRole !== "SUPER_ADMIN" && !!user.officeId;

/**
 * Can the user do `key` (e.g. "assets.assign") inside their own office?
 * Pass `categoryId` for inventory / asset actions on a specific item or asset.
 */
export function can(user, key, { categoryId } = {}) {
  if (!isOfficeMember(user) || !user.permissions.has(key)) return false;
  if (categoryId == null) return true;
  const limit = user.categoryLimits.get(key);
  return limit == null || limit.has(Number(categoryId));
}

export const canAny = (user, keys) => keys.some((k) => can(user, k));

/** Category ids the user may act on for `key`, or null for all. Use to filter lists. */
export function allowedCategories(user, key) {
  if (!can(user, key)) return new Set();
  return user.categoryLimits.get(key) ?? null;
}

/**
 * Prisma where-fragment limiting a list to the categories the user may see through any of `keys`
 * ({} when every category is allowed, an empty list when none is).
 */
export function categoryScope(user, keys) {
  const ids = new Set();
  for (const k of keys) {
    if (!can(user, k)) continue;
    const allowed = allowedCategories(user, k);
    if (allowed === null) return {};
    for (const id of allowed) ids.add(id);
  }
  return { categoryId: { in: [...ids] } };
}

/** Human label for the user's access, e.g. "Super Admin", "Office Admin", "Driver, Office Boy". */
export function accessLabel(user) {
  if (isSuperAdmin(user)) return "Super Admin";
  if (isOfficeAdmin(user)) return "Office Admin";
  return user.roleNames.length ? user.roleNames.join(", ") : "No role yet";
}


/**
 * Can `actor` hand out (create, edit or assign) a role with these permissions and category limits?
 * Returns null when allowed, otherwise the reason. The office Admin may grant anything; anyone
 * else (e.g. HR with roles.manage) only what they hold themselves, never wider categories, so
 * nobody can give themselves or others more access than they have.
 * role: { name, permissionKeys: string[], inventoryCategoryIds: number[], assetCategoryIds: number[] }
 */
export function grantProblem(actor, role) {
  if (isOfficeAdmin(actor)) return null;
  for (const key of role.permissionKeys) {
    if (!can(actor, key)) return `"${role.name}" includes a permission you don't have (${key}).`;
    const module = key.split(".")[0];
    if (!CATEGORY_MODULES.has(module)) continue;
    const mine = actor.categoryLimits.get(key);
    if (mine == null) continue; // the actor may use every category for this permission
    const theirs = module === "inventory" ? role.inventoryCategoryIds : role.assetCategoryIds;
    if (!theirs.length || theirs.some((c) => !mine.has(Number(c)))) {
      return `"${role.name}" covers categories you can't use for ${key}.`;
    }
  }
  return null;
}


/**
 * The resolved user as JSON (Sets and Maps become arrays / objects) so the backend can send it to
 * the frontend; hydrateAccess() turns it back into the shape can() / canAny() expect.
 */
export function serializeAccess(user) {
  if (!user) return null;
  const categoryLimits = {};
  for (const [key, set] of user.categoryLimits) categoryLimits[key] = set === null ? null : [...set];
  return { ...user, permissions: [...user.permissions], categoryLimits };
}

export function hydrateAccess(json) {
  if (!json) return null;
  const categoryLimits = new Map(Object.entries(json.categoryLimits || {}).map(([k, v]) => [k, v === null ? null : new Set(v)]));
  return { ...json, permissions: new Set(json.permissions || []), categoryLimits };
}
