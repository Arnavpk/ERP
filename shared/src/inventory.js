// Pure inventory helpers shared by the backend and the frontend.
import { toNum } from "./format.js";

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
