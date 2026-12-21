"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertCan, parse, protectedAction, UserError } from "@/lib/action";
import { inventoryCategorySchema, inventoryRequestSchema } from "@/lib/validation";
import { logActivity, notify, notifyAdmins } from "@/lib/notify";
import { alertIfStockCrossed, assertUnitQuantity, changeStock } from "@/lib/stock";
import { fmtQty } from "@/lib/utils";

// Inventory requests: someone asks for items → a person with inventory.issue approves / rejects
// and issues them (stock goes down with an ISSUE transaction) → returns go back into stock.
// Every step checks the permission for each item's category, inside the actor's office.

const idSchema = z.coerce.number().int().positive();
const round2 = (n) => Math.round(Number(n) * 100) / 100;

function refresh() {
  revalidatePath("/inventory", "layout");
  revalidatePath("/dashboard");
}

const requestInclude = { items: { include: { item: true } }, requester: { select: { id: true, name: true } } };

async function loadRequest(tx, actor, id) {
  const request = await tx.inventoryRequest.findFirst({ where: { id, officeId: actor.officeId }, include: requestInclude });
  if (!request) throw new UserError("Request not found.");
  return request;
}

/** The reviewer must hold `key` for every item category on the request. */
function assertForAllLines(actor, request, key) {
  for (const line of request.items) assertCan(actor, key, { categoryId: line.item.categoryId });
}

export const createInventoryRequestAction = protectedAction(async (actor, payload) => {
  const data = parse(inventoryRequestSchema, payload);
  const request = await prisma.$transaction(async (tx) => {
    const items = await tx.inventoryItem.findMany({ where: { id: { in: data.lines.map((l) => l.itemId) }, officeId: actor.officeId, isActive: true } });
    if (items.length !== data.lines.length) throw new UserError("One of the items is no longer available.");
    const byId = new Map(items.map((i) => [i.id, i]));
    for (const l of data.lines) {
      const item = byId.get(l.itemId);
      assertCan(actor, "inventory.request", { categoryId: item.categoryId });
      assertUnitQuantity(item.unit, l.quantity, `Quantity of ${item.name}`);
    }
    const created = await tx.inventoryRequest.create({
      data: {
        officeId: actor.officeId,
        requesterId: actor.id,
        purpose: data.purpose,
        items: { create: data.lines.map((l) => ({ itemId: l.itemId, quantityRequested: l.quantity })) },
      },
    });
    const summary = data.lines.map((l) => `${fmtQty(l.quantity)} ${byId.get(l.itemId).unit} ${byId.get(l.itemId).name}`).join(", ");
    await notifyAdmins(tx, actor.officeId, { type: "INFO", title: "New inventory request", message: `${actor.name} requested ${summary}.`, link: "/inventory/requests?tab=review" }, { exceptUserId: actor.id, permission: "inventory.issue" });
    await logActivity(tx, { officeId: actor.officeId, userId: actor.id, action: "INVENTORY_REQUESTED", entityType: "InventoryRequest", entityId: created.id, description: `${actor.name} requested ${summary}` });
    return created;
  });
  refresh();
  return { message: `Request #${request.id} sent.`, id: request.id };
}, { permission: "inventory.request" });

export const cancelInventoryRequestAction = protectedAction(async (actor, requestId) => {
  const id = idSchema.parse(requestId);
  await prisma.$transaction(async (tx) => {
    const request = await loadRequest(tx, actor, id);
    if (request.requesterId !== actor.id) throw new UserError("You can only cancel your own requests.");
    if (!["PENDING", "APPROVED"].includes(request.status)) throw new UserError("Only requests that haven't been issued can be cancelled.");
    await tx.inventoryRequest.update({ where: { id }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    await logActivity(tx, { officeId: actor.officeId, userId: actor.id, action: "INVENTORY_REQUEST_CANCELLED", entityType: "InventoryRequest", entityId: id, description: `Request #${id} cancelled by ${actor.name}` });
  });
  refresh();
  return { message: "Request cancelled." };
}, { permission: "inventory.request" });

export const rejectInventoryRequestAction = protectedAction(async (actor, requestId, reason) => {
  const id = idSchema.parse(requestId);
  const why = z.string().trim().max(255).optional().parse(reason ?? "") || null;
  const request = await prisma.$transaction(async (tx) => {
    const r = await loadRequest(tx, actor, id);
    assertForAllLines(actor, r, "inventory.issue");
    if (r.status === "PARTIALLY_ISSUED") {
      // Part of it was already issued: close it with what was given instead of rejecting.
      for (const l of r.items) await tx.inventoryRequestItem.update({ where: { id: l.id }, data: { quantityApproved: l.quantityIssued } });
      await tx.inventoryRequest.update({ where: { id }, data: { status: "ISSUED", rejectionReason: why ? `Closed: ${why}` : "Closed with what was issued" } });
      await notify(tx, r.requesterId, { type: "INFO", title: "Inventory request closed", message: `Request #${id} was closed with the items already issued${why ? `: ${why}` : "."}`, link: "/inventory/requests" });
      await logActivity(tx, { officeId: actor.officeId, userId: actor.id, action: "INVENTORY_REQUEST_CLOSED", entityType: "InventoryRequest", entityId: id, description: `Request #${id} from ${r.requester.name} closed with what was issued` });
      return { ...r, closed: true };
    }
    if (!["PENDING", "APPROVED"].includes(r.status)) throw new UserError("This request has already been handled.");
    await tx.inventoryRequest.update({ where: { id }, data: { status: "REJECTED", reviewedById: actor.id, reviewedAt: new Date(), rejectionReason: why } });
    await notify(tx, r.requesterId, { type: "WARNING", title: "Inventory request rejected", message: `Request #${id} was rejected${why ? `: ${why}` : "."}`, link: "/inventory/requests" });
    await logActivity(tx, { officeId: actor.officeId, userId: actor.id, action: "INVENTORY_REQUEST_REJECTED", entityType: "InventoryRequest", entityId: id, description: `Request #${id} from ${r.requester.name} rejected${why ? ` (${why})` : ""}` });
    return r;
  });
  refresh();
  return { message: request.closed ? `Request #${request.id} closed.` : `Request #${request.id} rejected.` };
}, { permission: "inventory.issue" });

/**
 * Approves and issues in one step. `quantities` maps request line id → quantity to issue now
 * (defaults to what is still outstanding). Lines can be issued in several goes; the request is
 * ISSUED once every line is complete, otherwise PARTIALLY_ISSUED.
 */
export const issueInventoryRequestAction = protectedAction(async (actor, requestId, quantities = {}) => {
  const id = idSchema.parse(requestId);
  const qty = z.record(z.string(), z.coerce.number().min(0)).parse(quantities || {});
  const result = await prisma.$transaction(async (tx) => {
    const r = await loadRequest(tx, actor, id);
    assertForAllLines(actor, r, "inventory.issue");
    if (!["PENDING", "APPROVED", "PARTIALLY_ISSUED"].includes(r.status)) throw new UserError("This request can't be issued any more.");
    let issuedNow = 0;
    const issuedText = [];
    for (const line of r.items) {
      const target = line.quantityApproved ?? line.quantityRequested;
      const outstanding = round2(Number(target) - Number(line.quantityIssued));
      const give = round2(qty[String(line.id)] ?? outstanding);
      if (give < 0 || give > outstanding) throw new UserError(`You can issue at most ${fmtQty(outstanding)} ${line.item.unit} of ${line.item.name}.`);
      if (!give) continue;
      assertUnitQuantity(line.item.unit, give, `Quantity of ${line.item.name}`);
      const before = Number((await tx.inventoryItem.findUnique({ where: { id: line.itemId }, select: { quantity: true } })).quantity);
      const balance = await changeStock(tx, { item: line.item, delta: -give, userId: actor.id, type: "ISSUE", note: `Request #${id} for ${r.requester.name}`, requestItemId: line.id });
      await tx.inventoryRequestItem.update({ where: { id: line.id }, data: { quantityIssued: { increment: give }, quantityApproved: line.quantityApproved ?? line.quantityRequested } });
      await alertIfStockCrossed(tx, { ...line.item, quantity: balance }, before, balance, actor.id);
      issuedNow += 1;
      issuedText.push(`${fmtQty(give)} ${line.item.unit} ${line.item.name}`);
    }
    if (!issuedNow) throw new UserError("Nothing to issue: enter a quantity for at least one item.");
    const lines = await tx.inventoryRequestItem.findMany({ where: { requestId: id } });
    const complete = lines.every((l) => Number(l.quantityIssued) >= Number(l.quantityApproved ?? l.quantityRequested));
    const status = complete ? "ISSUED" : "PARTIALLY_ISSUED";
    await tx.inventoryRequest.update({ where: { id }, data: { status, reviewedById: r.reviewedById ?? actor.id, reviewedAt: r.reviewedAt ?? new Date() } });
    await notify(tx, r.requesterId, { type: "SUCCESS", title: complete ? "Your items are ready" : "Part of your request was issued", message: `Request #${id}: ${issuedText.join(", ")}.`, link: "/inventory/requests" });
    await logActivity(tx, { officeId: actor.officeId, userId: actor.id, action: "INVENTORY_ISSUED", entityType: "InventoryRequest", entityId: id, description: `Issued ${issuedText.join(", ")} to ${r.requester.name} (request #${id})` });
    return { status };
  }, { timeout: 20000 });
  refresh();
  return { message: result.status === "ISSUED" ? `Request #${id} issued.` : `Request #${id} partly issued; the rest stays open.` };
}, { permission: "inventory.issue" });

/** Puts issued items back into stock (e.g. an unused extension cord), with a RETURN transaction. */
export const returnInventoryItemAction = protectedAction(async (actor, requestItemId, quantity, note) => {
  const id = idSchema.parse(requestItemId);
  const amount = round2(z.coerce.number().positive("Quantity must be greater than 0").parse(quantity));
  const text = z.string().trim().max(255).optional().parse(note ?? "") || null;
  const res = await prisma.$transaction(async (tx) => {
    const line = await tx.inventoryRequestItem.findFirst({ where: { id, request: { officeId: actor.officeId } }, include: { item: true, request: { include: { requester: { select: { name: true } } } } } });
    if (!line) throw new UserError("Request line not found.");
    assertCan(actor, "inventory.return", { categoryId: line.item.categoryId });
    const open = round2(Number(line.quantityIssued) - Number(line.quantityReturned));
    if (amount > open) throw new UserError(`At most ${fmtQty(open)} ${line.item.unit} can be returned.`);
    assertUnitQuantity(line.item.unit, amount, "Quantity");
    await changeStock(tx, { item: line.item, delta: amount, userId: actor.id, type: "RETURN", note: text || `Returned from request #${line.requestId}`, requestItemId: line.id });
    await tx.inventoryRequestItem.update({ where: { id }, data: { quantityReturned: { increment: amount } } });
    await logActivity(tx, { officeId: actor.officeId, userId: actor.id, action: "INVENTORY_RETURNED", entityType: "InventoryRequest", entityId: line.requestId, description: `${fmtQty(amount)} ${line.item.unit} ${line.item.name} returned to stock (request #${line.requestId}, ${line.request.requester.name})` });
    return line;
  });
  refresh();
  return { message: `${fmtQty(amount)} ${res.item.unit} of ${res.item.name} returned to stock.` };
}, { permission: "inventory.return" });

// ─────────────── Categories (office Admin) ───────────────

async function assertCategoryFree(officeId, { name, code }, exceptId) {
  const clash = await prisma.inventoryCategory.findFirst({ where: { officeId, OR: [{ name: { equals: name, mode: "insensitive" } }, { code }], NOT: exceptId ? { id: exceptId } : undefined } });
  if (clash) throw new UserError(clash.code === code ? `Code ${code} is already used by ${clash.name}.` : `A category named "${clash.name}" already exists.`);
}

export const createInventoryCategoryAction = protectedAction(async (actor, formData) => {
  const data = parse(inventoryCategorySchema, formData);
  await assertCategoryFree(actor.officeId, data);
  await prisma.$transaction(async (tx) => {
    const c = await tx.inventoryCategory.create({ data: { ...data, officeId: actor.officeId } });
    await logActivity(tx, { officeId: actor.officeId, userId: actor.id, action: "INVENTORY_CATEGORY_CREATED", entityType: "InventoryCategory", entityId: c.id, description: `Inventory category ${c.name} (${c.code}) created` });
  });
  refresh();
  return { message: `Category ${data.name} created.` };
}, { access: "OFFICE_ADMIN" });

export const updateInventoryCategoryAction = protectedAction(async (actor, categoryId, formData) => {
  const id = idSchema.parse(categoryId);
  const data = parse(inventoryCategorySchema, formData);
  const current = await prisma.inventoryCategory.findFirst({ where: { id, officeId: actor.officeId } });
  if (!current) throw new UserError("Category not found.");
  await assertCategoryFree(actor.officeId, data, id);
  await prisma.$transaction(async (tx) => {
    await tx.inventoryCategory.update({ where: { id }, data });
    await logActivity(tx, { officeId: actor.officeId, userId: actor.id, action: "INVENTORY_CATEGORY_UPDATED", entityType: "InventoryCategory", entityId: id, description: `Inventory category ${data.name} updated` });
  });
  refresh();
  return { message: "Category saved." };
}, { access: "OFFICE_ADMIN" });

export const setInventoryCategoryActiveAction = protectedAction(async (actor, categoryId, active) => {
  const id = idSchema.parse(categoryId);
  const isActive = z.boolean().parse(active);
  const current = await prisma.inventoryCategory.findFirst({ where: { id, officeId: actor.officeId }, include: { _count: { select: { items: { where: { isActive: true } } } } } });
  if (!current) throw new UserError("Category not found.");
  if (!isActive && current._count.items) throw new UserError(`${current.name} still has ${current._count.items} active item(s). Archive or move them first.`);
  await prisma.$transaction(async (tx) => {
    await tx.inventoryCategory.update({ where: { id }, data: { isActive } });
    await logActivity(tx, { officeId: actor.officeId, userId: actor.id, action: isActive ? "INVENTORY_CATEGORY_ACTIVATED" : "INVENTORY_CATEGORY_DEACTIVATED", entityType: "InventoryCategory", entityId: id, description: `Inventory category ${current.name} ${isActive ? "activated" : "deactivated"}` });
  });
  refresh();
  return { message: isActive ? `${current.name} is active again.` : `${current.name} deactivated.` };
}, { access: "OFFICE_ADMIN" });
