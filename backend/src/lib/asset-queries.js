import { prisma } from "./prisma.js";
export { assetPerms, serializeAsset } from "@oms/shared/assets.js";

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
