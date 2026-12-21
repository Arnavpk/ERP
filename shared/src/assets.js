// Pure asset helpers shared by the backend views and the frontend pages.
import { can } from "./access.mjs";
import { dbDateToISO } from "./dates.js";

/** What this user may do with assets of one category (pages use it to show buttons; actions check again). */
export function assetPerms(user, categoryId) {
  const k = (a) => can(user, `assets.${a}`, { categoryId });
  return { assign: k("assign"), unassign: k("unassign"), transfer: k("transfer"), edit: k("edit"), delete: k("delete") };
}

/** An asset row (with category and current assignment) as a plain object for the UI. */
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
