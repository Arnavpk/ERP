import "server-only";
import { prisma } from "./prisma";
import { ALL_PERMISSION_KEYS } from "./permissions.mjs";
import { can, grantProblem, isOfficeAdmin } from "./auth";
import { roleInclude, roleShape } from "./roles";

/** Everything the roles pages need for one office, ready for client components. */
export async function loadRoles(user) {
  const [rows, invCats, assetCats] = await Promise.all([
    prisma.customRole.findMany({ where: { officeId: user.officeId }, include: { ...roleInclude, _count: { select: { users: { where: { user: { isActive: true } } } } } }, orderBy: [{ isActive: "desc" }, { name: "asc" }] }),
    prisma.inventoryCategory.findMany({ where: { officeId: user.officeId, isActive: true }, select: { id: true, name: true }, orderBy: { sortOrder: "asc" } }),
    prisma.assetCategory.findMany({ where: { officeId: user.officeId, isActive: true }, select: { id: true, name: true }, orderBy: { sortOrder: "asc" } }),
  ]);
  const canManage = can(user, "roles.manage");
  const roles = rows.map((r) => {
    const shape = roleShape(r);
    return {
      id: r.id,
      name: r.name,
      description: r.description,
      isActive: r.isActive,
      userCount: r._count.users,
      permissions: shape.permissionKeys,
      inventoryCategoryIds: shape.inventoryCategoryIds,
      assetCategoryIds: shape.assetCategoryIds,
      editable: canManage && !grantProblem(user, shape),
    };
  });
  // Keys this person may hand out: everything for the Admin, otherwise what they hold.
  const grantable = isOfficeAdmin(user) ? ALL_PERMISSION_KEYS : ALL_PERMISSION_KEYS.filter((k) => can(user, k));
  return { roles, categories: { inventory: invCats, asset: assetCats }, canManage, grantable };
}
