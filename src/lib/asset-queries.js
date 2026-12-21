import "server-only";
import { prisma } from "./prisma";
import { dbDateToISO } from "./dates";
import { can } from "./auth";

/** What this user may do with assets of one category (pages use it to show buttons; actions check again). */
export function assetPerms(user, categoryId) {
  const k = (a) => can(user, `assets.${a}`, { categoryId });
  return { assign: k("assign"), unassign: k("unassign"), transfer: k("transfer"), edit: k("edit"), delete: k("delete") };
}

export const assetInclude = {
  category: true,
  assignments: { where: { returnedAt: null }, include: { user: { select: { id: true, name: true } } }, take: 1 },
};

/** Active categories of ONE office. */
export async function getAssetCategories(officeId) {
  if (!officeId) throw new Error("getAssetCategories requires an officeId");
  const cats = await prisma.assetCategory.findMany({ where: { officeId, isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
  return cats.map((c) => ({ id: c.id, name: c.name, group: c.group, assignable: c.assignable }));
}

/** People in this office that assets can be assigned to. */
export async function getActiveEmployees(officeId) {
  return prisma.user.findMany({
    where: { officeId, isActive: true },
    select: { id: true, name: true, department: true },
    orderBy: { name: "asc" },
  });
}

export function serializeAsset(a) {
  const current = a.assignments?.[0];
  return {
    id: a.id,
    name: a.name,
    assetTag: a.assetTag,
    categoryId: a.categoryId,
    categoryName: a.category?.name,
    group: a.category?.group,
    assignable: a.category?.assignable ?? true,
    brandModel: a.brandModel,
    serialNumber: a.serialNumber,
    purchaseDate: a.purchaseDate ? dbDateToISO(a.purchaseDate) : "",
    location: a.location,
    condition: a.condition,
    status: a.status,
    remarks: a.remarks,
    isActive: a.isActive,
    currentAssignment: current
      ? {
        id: current.id,
        userId: current.user.id,
        userName: current.user.name,
        assignedAt: dbDateToISO(current.assignedAt),
        expectedReturnDate: current.expectedReturnDate ? dbDateToISO(current.expectedReturnDate) : null,
      }
      : null,
  };
}
