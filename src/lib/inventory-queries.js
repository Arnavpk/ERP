import "server-only";
import { prisma } from "./prisma";
import { toNum } from "./utils";

/** Active categories of ONE office. */
export async function getInventoryCategories(officeId) {
  if (!officeId) throw new Error("getInventoryCategories requires an officeId");
  return prisma.inventoryCategory.findMany({ where: { officeId, isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
}

/** Prisma where-clause for a stock status filter: "low" | "out" | "" */
export function stockWhere(status) {
  const fields = prisma.inventoryItem.fields;
  if (status === "out") return { quantity: { lte: 0 } };
  if (status === "low") return { AND: [{ quantity: { gt: 0 } }, { quantity: { lte: fields.minStockLevel } }] };
  if (status === "attention") return { quantity: { lte: fields.minStockLevel } };
  return {};
}

/** Convert an item row (with category) to a plain, client-safe object. */
export function serializeItem(i) {
  return {
    id: i.id,
    itemCode: i.itemCode,
    name: i.name,
    description: i.description,
    unit: i.unit,
    quantity: toNum(i.quantity),
    minStockLevel: toNum(i.minStockLevel),
    location: i.location,
    isActive: i.isActive,
    categoryId: i.categoryId,
    categoryName: i.category?.name,
    categoryCode: i.category?.code,
    createdAt: i.createdAt,
  };
}
