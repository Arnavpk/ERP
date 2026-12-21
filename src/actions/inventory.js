"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertCan, parse, protectedAction, UserError } from "@/lib/action";
import { inventoryItemSchema, newInventoryItemSchema, stockMovementSchema, usageSchema } from "@/lib/validation";
import { logActivity, notifyAdmins } from "@/lib/notify";
import { stockStatus, unitAllowsDecimal } from "@/lib/constants";
import { fmtQty } from "@/lib/utils";
import { alertIfStockCrossed, nextItemCode } from "@/lib/stock";


function refresh() {
  revalidatePath("/inventory", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/reports");
}

function assertUnitQuantity(unit, value, label) {
  if (!unitAllowsDecimal(unit) && !Number.isInteger(value)) {
    throw new UserError(`${label} must be a whole number for ${unit}.`);
  }
}

async function assertUniqueName(officeId, categoryId, name, exceptId) {
  const dup = await prisma.inventoryItem.findFirst({
    where: { officeId, categoryId, name: { equals: name, mode: "insensitive" }, isActive: true, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  if (dup) throw new UserError(`An active item named "${name}" already exists in this category.`);
}

async function assertCodeFree(officeId, itemCode, exceptId) {
  if (!itemCode) return;
  const dup = await prisma.inventoryItem.findFirst({ where: { officeId, itemCode, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { name: true } });
  if (dup) throw new UserError(`Item code ${itemCode} is already used by ${dup.name}.`);
}

// ─────────────────────────── Admin: item management ───────────────────────────

export const createItemAction = protectedAction(async (user, formData) => {
  const data = parse(newInventoryItemSchema, formData);
  assertUnitQuantity(data.unit, data.quantity, "Available quantity");
  assertUnitQuantity(data.unit, data.minStockLevel, "Minimum stock level");
  const category = await prisma.inventoryCategory.findFirst({ where: { id: data.categoryId, officeId: user.officeId, isActive: true } });
  if (!category) throw new UserError("Selected category does not exist.");
  assertCan(user, "inventory.create", { categoryId: category.id });
  await assertUniqueName(user.officeId, data.categoryId, data.name);
  await assertCodeFree(user.officeId, data.itemCode);

  const item = await prisma.$transaction(async (tx) => {
    const itemCode = data.itemCode || (await nextItemCode(tx, user.officeId, category.code));
    const created = await tx.inventoryItem.create({ data: { ...data, itemCode, officeId: user.officeId } });
    if (data.quantity > 0) {
      await tx.inventoryTransaction.create({
        data: { officeId: user.officeId, itemId: created.id, userId: user.id, type: "STOCK_IN", quantity: data.quantity, balanceAfter: data.quantity, note: "Opening stock" },
      });
    }
    await logActivity(tx, {
      officeId: user.officeId,
      userId: user.id,
      action: "ITEM_CREATED",
      entityType: "InventoryItem",
      entityId: created.id,
      description: `Added inventory item ${created.name} (${category.name}) with ${fmtQty(data.quantity)} ${data.unit}`,
    });
    return created;
  });
  refresh();
  return { message: `${item.name} added to inventory.`, id: item.id };
}, { permission: "inventory.create" });

/** Edits item details. Quantity is never edited directly — only through Stock In / Stock Out / Usage. */
export const updateItemAction = protectedAction(async (user, itemId, formData) => {
  const id = z.coerce.number().int().positive().parse(itemId);
  const data = parse(inventoryItemSchema, formData);
  const item = await prisma.inventoryItem.findFirst({ where: { id, officeId: user.officeId } });
  if (!item) throw new UserError("Item not found.");
  assertCan(user, "inventory.edit", { categoryId: item.categoryId });
  if (data.unit !== item.unit && !unitAllowsDecimal(data.unit) && !Number.isInteger(Number(item.quantity))) {
    throw new UserError(`Current stock (${fmtQty(item.quantity)}) has decimals, so the unit cannot be changed to ${data.unit}.`);
  }
  assertUnitQuantity(data.unit, data.minStockLevel, "Minimum stock level");
  const category = await prisma.inventoryCategory.findFirst({ where: { id: data.categoryId, officeId: user.officeId, isActive: true } });
  if (!category) throw new UserError("Selected category does not exist.");
  assertCan(user, "inventory.edit", { categoryId: category.id });
  await assertUniqueName(user.officeId, data.categoryId, data.name, id);
  await assertCodeFree(user.officeId, data.itemCode, id);

  await prisma.$transaction(async (tx) => {
    await tx.inventoryItem.update({ where: { id }, data: { ...data, itemCode: data.itemCode || item.itemCode || (await nextItemCode(tx, user.officeId, category.code)) } });
    await logActivity(tx, { officeId: user.officeId, userId: user.id, action: "ITEM_UPDATED", entityType: "InventoryItem", entityId: id, description: `Updated details of ${data.name}` });
  });
  refresh();
  return { message: "Item updated." };
}, { permission: "inventory.edit" });

/** "Delete" = archive. Usage and stock history are always kept. */
export const archiveItemAction = protectedAction(async (user, itemId) => {
  const id = z.coerce.number().int().positive().parse(itemId);
  const item = await prisma.inventoryItem.findFirst({ where: { id, officeId: user.officeId } });
  if (!item) throw new UserError("Item not found.");
  assertCan(user, "inventory.delete", { categoryId: item.categoryId });
  await prisma.$transaction(async (tx) => {
    await tx.inventoryItem.update({ where: { id }, data: { isActive: false } });
    await logActivity(tx, { officeId: user.officeId, userId: user.id, action: "ITEM_ARCHIVED", entityType: "InventoryItem", entityId: id, description: `Archived inventory item ${item.name}` });
  });
  refresh();
  return { message: `${item.name} archived. Its history is kept in reports.` };
}, { permission: "inventory.delete" });

export const restoreItemAction = protectedAction(async (user, itemId) => {
  const id = z.coerce.number().int().positive().parse(itemId);
  const item = await prisma.inventoryItem.findFirst({ where: { id, officeId: user.officeId } });
  if (!item) throw new UserError("Item not found.");
  assertCan(user, "inventory.delete", { categoryId: item.categoryId });
  await assertUniqueName(user.officeId, item.categoryId, item.name, id);
  await prisma.$transaction(async (tx) => {
    await tx.inventoryItem.update({ where: { id }, data: { isActive: true } });
    await logActivity(tx, { officeId: user.officeId, userId: user.id, action: "ITEM_RESTORED", entityType: "InventoryItem", entityId: id, description: `Restored inventory item ${item.name}` });
  });
  refresh();
  return { message: `${item.name} restored.` };
}, { permission: "inventory.delete" });

// ─────────────────────────── Admin: stock movements ───────────────────────────

export const stockInAction = protectedAction(async (user, formData) => {
  const data = parse(stockMovementSchema, formData);
  const result = await prisma.$transaction(async (tx) => {
    const item = await tx.inventoryItem.findFirst({ where: { id: data.itemId, officeId: user.officeId } });
    if (!item || !item.isActive) throw new UserError("Item not found or archived.");
    assertCan(user, "inventory.manage_stock", { categoryId: item.categoryId });
    assertUnitQuantity(item.unit, data.quantity, "Quantity");
    const updated = await tx.inventoryItem.update({ where: { id: item.id }, data: { quantity: { increment: data.quantity } } });
    await tx.inventoryTransaction.create({
      data: { officeId: user.officeId, itemId: item.id, userId: user.id, type: "STOCK_IN", quantity: data.quantity, balanceAfter: updated.quantity, note: data.note },
    });
    await logActivity(tx, {
      officeId: user.officeId,
      userId: user.id,
      action: "STOCK_IN",
      entityType: "InventoryItem",
      entityId: item.id,
      description: `Stock in: +${fmtQty(data.quantity)} ${item.unit} ${item.name} (now ${fmtQty(updated.quantity)})`,
    });
    return { item, balance: updated.quantity };
  }, { isolationLevel: "ReadCommitted" });
  refresh();
  return { message: `Added ${fmtQty(data.quantity)} ${result.item.unit} of ${result.item.name}. New stock: ${fmtQty(result.balance)}.` };
}, { permission: "inventory.manage_stock" });

export const stockOutAction = protectedAction(async (user, formData) => {
  const data = parse(stockMovementSchema, formData);
  if (!data.note) throw new UserError("Please enter a reason for the stock deduction.");
  const result = await deductStock({ user, itemId: data.itemId, quantity: data.quantity, note: data.note, type: "STOCK_OUT" });
  refresh();
  return { message: `Deducted ${fmtQty(data.quantity)} ${result.item.unit} of ${result.item.name}. Remaining: ${fmtQty(result.balance)}.` };
}, { permission: "inventory.manage_stock" });

// ─────────────────────────── Employee: usage ───────────────────────────

export const recordUsageAction = protectedAction(async (user, formData) => {
  const data = parse(usageSchema, formData);
  const result = await deductStock({ user, itemId: data.itemId, quantity: data.quantity, note: data.note, type: "USAGE" });
  refresh();
  return { message: `Usage recorded: ${fmtQty(data.quantity)} ${result.item.unit} of ${result.item.name}.`, balance: Number(result.balance) };
}, { permission: "inventory.request" });

/**
 * Atomic deduction inside a database transaction. The conditional UPDATE
 * (quantity >= requested) guarantees stock can never go negative, even when
 * two people submit at the same moment.
 */
class InsufficientStock extends Error {
  constructor(item) {
    super("insufficient stock");
    this.item = item;
  }
}

async function deductStock(args) {
  try {
    return await deductStockTx(args);
  } catch (e) {
    if (!(e instanceof InsufficientStock)) throw e;
    // Re-read outside the failed transaction so the message shows the latest committed stock.
    const current = await prisma.inventoryItem.findUnique({ where: { id: e.item.id }, select: { quantity: true } });
    const available = Number(current?.quantity ?? 0);
    throw new UserError(
      available <= 0
        ? `${e.item.name} is out of stock.`
        : `Only ${fmtQty(available)} ${e.item.unit} of ${e.item.name} available. You cannot use more than the available stock.`
    );
  }
}

async function deductStockTx({ user, itemId, quantity, note, type }) {
  return prisma.$transaction(async (tx) => {
    const item = await tx.inventoryItem.findFirst({ where: { id: itemId, officeId: user.officeId } });
    if (!item || !item.isActive) throw new UserError("This item is no longer available.");
    assertCan(user, type === "USAGE" ? "inventory.request" : "inventory.manage_stock", { categoryId: item.categoryId });
    assertUnitQuantity(item.unit, quantity, "Quantity");

    const res = await tx.inventoryItem.updateMany({
      where: { id: itemId, officeId: user.officeId, isActive: true, quantity: { gte: quantity } },
      data: { quantity: { decrement: quantity } },
    });
    if (res.count === 0) throw new InsufficientStock(item);
    const updated = await tx.inventoryItem.findUnique({ where: { id: itemId } });
    await tx.inventoryTransaction.create({
      data: { officeId: user.officeId, itemId, userId: user.id, type, quantity, balanceAfter: updated.quantity, note },
    });
    await logActivity(tx, {
      officeId: user.officeId,
      userId: user.id,
      action: type,
      entityType: "InventoryItem",
      entityId: itemId,
      description:
        type === "USAGE"
          ? `${user.name} used ${fmtQty(quantity)} ${item.unit} of ${item.name}`
          : `Stock out: -${fmtQty(quantity)} ${item.unit} ${item.name} (${note})`,
    });
    const before = Math.round((Number(updated.quantity) + quantity) * 100) / 100;
    await alertIfStockCrossed(tx, updated, before, Number(updated.quantity), user.id);
    return { item, balance: updated.quantity };
  }, { isolationLevel: "ReadCommitted" });
}
