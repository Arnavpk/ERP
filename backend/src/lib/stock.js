import { UserError } from "./action.js";
import { fmtQty } from "@oms/shared/format.js";
import { stockStatus, unitAllowsDecimal } from "@oms/shared/constants.js";
import { logActivity, notifyAdmins } from "./notify.js";

// Shared stock bookkeeping. Every change to InventoryItem.quantity goes through a transaction row,
// so the history always explains the balance. Callers check permissions first.

/** Next free item code for a category, e.g. STA-0007 (unique per office; used to match Excel rows). */
export async function nextItemCode(db, officeId, categoryCode) {
  const prefix = `${categoryCode}-`;
  const rows = await db.inventoryItem.findMany({ where: { officeId, itemCode: { startsWith: prefix } }, select: { itemCode: true } });
  const max = rows.reduce((m, r) => Math.max(m, Number(r.itemCode.slice(prefix.length)) || 0), 0);
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

export function assertUnitQuantity(unit, value, label) {
  if (!unitAllowsDecimal(unit) && !Number.isInteger(Number(value))) {
    throw new UserError(`${label} must be a whole number for ${unit}.`);
  }
}

/**
 * Adds (delta > 0) or removes (delta < 0) stock atomically and records the transaction.
 * Removing uses a conditional update, so stock can never go below zero even under concurrency
 * (the database CHECK constraint is the final guard).
 */
export async function changeStock(tx, { item, delta, userId, type, note = null, requestItemId = null, importLogId = null }) {
  const qty = Math.abs(Number(delta));
  if (!qty) return Number(item.quantity);
  if (delta < 0) {
    const res = await tx.inventoryItem.updateMany({ where: { id: item.id, quantity: { gte: qty } }, data: { quantity: { decrement: qty } } });
    if (res.count === 0) {
      const now = await tx.inventoryItem.findUnique({ where: { id: item.id }, select: { quantity: true } });
      throw new UserError(`Only ${fmtQty(now?.quantity ?? 0)} ${item.unit} of ${item.name} in stock.`);
    }
  } else {
    await tx.inventoryItem.update({ where: { id: item.id }, data: { quantity: { increment: qty } } });
  }
  const { quantity } = await tx.inventoryItem.findUnique({ where: { id: item.id }, select: { quantity: true } });
  await tx.inventoryTransaction.create({
    data: { officeId: item.officeId, itemId: item.id, userId, type, quantity: qty, balanceAfter: quantity, note, requestItemId, importLogId },
  });
  return Number(quantity);
}

/** Notify admins only when an item crosses into Low / Out of Stock (no repeat spam). */
export async function alertIfStockCrossed(tx, item, before, after, actorId) {
  const prev = stockStatus(before, item.minStockLevel);
  const next = stockStatus(after, item.minStockLevel);
  if (prev === next || next === "OK") return;
  const out = next === "OUT";
  await notifyAdmins(tx, item.officeId, {
    type: out ? "ERROR" : "WARNING",
    title: out ? "Out of stock" : "Inventory running low",
    message: out
      ? `${item.name} is now out of stock.`
      : `${item.name} is low: ${fmtQty(after)} ${item.unit} left (minimum ${fmtQty(item.minStockLevel)}).`,
    link: `/inventory/${item.id}`,
  }, { permission: "inventory.manage_stock" });
  await logActivity(tx, {
    officeId: item.officeId,
    userId: actorId,
    action: out ? "OUT_OF_STOCK" : "LOW_STOCK",
    entityType: "InventoryItem",
    entityId: item.id,
    description: `${item.name} reached ${out ? "zero stock" : "low stock level"} (${fmtQty(after)} ${item.unit})`,
  });
}

