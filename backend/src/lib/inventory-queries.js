import { prisma } from "./prisma.js";
export { serializeItem } from "@oms/shared/inventory.js";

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
