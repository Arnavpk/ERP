// Views for the inventory pages.
import { prisma } from "../../lib/prisma.js";
import { can, canAny, categoryScope, requirePermission } from "../../lib/auth.js";
import { notFound } from "../../lib/http-errors.js";
import { getInventoryCategories, serializeItem, stockWhere } from "../../lib/inventory-queries.js";
import { param, PAGE_SIZE, pageFromParams } from "@oms/shared/format.js";

const MANAGE_KEYS = ["inventory.create", "inventory.edit", "inventory.delete", "inventory.manage_stock"];
const ITEM_KEYS = ["inventory.view", "inventory.create", "inventory.edit", "inventory.delete", "inventory.manage_stock"];
const OPEN = ["PENDING", "APPROVED", "PARTIALLY_ISSUED"];

function searchWhere(q) {
  if (!q) return {};
  return { OR: [{ name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }, { location: { contains: q, mode: "insensitive" } }] };
}

export default {
  "/inventory": async ({ sp }) => {
    const user = await requirePermission("inventory.view", "inventory.request", ...MANAGE_KEYS);
    const officeId = user.officeId;
    if (canAny(user, MANAGE_KEYS)) {
      const category = param(sp, "category");
      const q = param(sp, "q").trim();
      const stock = param(sp, "stock");
      const archived = category === "archived";
      const scope = categoryScope(user, ["inventory.view", ...MANAGE_KEYS]);
      const categories = (await getInventoryCategories(officeId)).filter((c) => !scope.categoryId || scope.categoryId.in.includes(c.id));
      const where = {
        officeId,
        ...scope,
        isActive: !archived,
        ...(category && !archived ? { category: { code: category } } : {}),
        ...searchWhere(q),
        ...stockWhere(stock),
      };
      const [items, counts, archivedCount, allActive] = await Promise.all([
        prisma.inventoryItem.findMany({ where, include: { category: true }, orderBy: [{ category: { sortOrder: "asc" } }, { name: "asc" }] }),
        prisma.inventoryItem.groupBy({ by: ["categoryId"], where: { officeId, ...scope, isActive: true }, _count: true }),
        prisma.inventoryItem.count({ where: { officeId, ...scope, isActive: false } }),
        prisma.inventoryItem.findMany({ where: { officeId, ...categoryScope(user, ["inventory.manage_stock"]), isActive: true }, include: { category: true }, orderBy: { name: "asc" } }),
      ]);
      return {
        mode: "admin",
        categories,
        countBy: Object.fromEntries(counts.map((c) => [c.categoryId, c._count])),
        total: counts.reduce((s, c) => s + c._count, 0),
        archivedCount,
        rows: items.map(serializeItem),
        stockItems: allActive.map(serializeItem),
      };
    }

    // Employee: use items, or see their own usage history.
    const tab = param(sp, "tab") === "history" ? "history" : "use";
    const scope = categoryScope(user, ["inventory.request", "inventory.view"]);
    const categories = (await getInventoryCategories(officeId)).filter((c) => !scope.categoryId || scope.categoryId.in.includes(c.id));
    if (tab === "use") {
      const category = param(sp, "category") || categories[0]?.code || "";
      const q = param(sp, "q").trim();
      const items = (
        await prisma.inventoryItem.findMany({
          where: { officeId, isActive: true, categoryId: { in: categories.map((c) => c.id) }, ...(q ? {} : { category: { code: category } }), ...searchWhere(q) },
          include: { category: true },
          orderBy: { name: "asc" },
        })
      ).map(serializeItem);
      return { mode: "employee", tab, categories, items };
    }
    const page = pageFromParams(sp);
    const where = { userId: user.id, type: "USAGE" };
    const [rows, total] = await Promise.all([
      prisma.inventoryTransaction.findMany({
        where,
        include: { item: { include: { category: true } } },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.inventoryTransaction.count({ where }),
    ]);
    return { mode: "employee", tab, categories, page, rows, total };
  },

  "/inventory/:id": async ({ sp, params }) => {
    const user = await requirePermission(...ITEM_KEYS);
    const itemId = Number(params.id);
    if (!Number.isInteger(itemId)) notFound();
    const record = await prisma.inventoryItem.findFirst({ where: { id: itemId, officeId: user.officeId }, include: { category: true } });
    if (!record || !ITEM_KEYS.some((k) => can(user, k, { categoryId: record.categoryId }))) notFound();
    const page = pageFromParams(sp);

    const [transactions, total, totals, categories] = await Promise.all([
      prisma.inventoryTransaction.findMany({
        where: { itemId },
        include: { user: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.inventoryTransaction.count({ where: { itemId } }),
      prisma.inventoryTransaction.groupBy({ by: ["type"], where: { itemId }, _sum: { quantity: true } }),
      getInventoryCategories(user.officeId),
    ]);
    const sum = Object.fromEntries(totals.map((t) => [t.type, Number(t._sum.quantity || 0)]));
    return { item: serializeItem(record), page, transactions, total, sum, categories };
  },

  "/inventory/requests": async ({ sp }) => {
    const user = await requirePermission("inventory.request", "inventory.issue", "inventory.return");
    const canReview = canAny(user, ["inventory.issue", "inventory.return"]);
    const canRequest = can(user, "inventory.request");
    const tab = canReview && (param(sp, "tab") === "review" || !canRequest) ? "review" : "mine";
    const status = param(sp, "status") === "closed" ? "closed" : "open";
    const page = pageFromParams(sp);

    const reviewScope = categoryScope(user, ["inventory.issue", "inventory.return"]);
    const where =
      tab === "mine"
        ? { officeId: user.officeId, requesterId: user.id }
        : { officeId: user.officeId, items: { some: { item: reviewScope } }, ...(status === "open" ? { status: { in: OPEN } } : { status: { notIn: OPEN } }) };

    const requestScope = categoryScope(user, ["inventory.request"]);
    const [requests, total, openCount, requestable] = await Promise.all([
      prisma.inventoryRequest.findMany({
        where,
        include: { requester: { select: { name: true } }, reviewedBy: { select: { name: true } }, items: { include: { item: true }, orderBy: { id: "asc" } } },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.inventoryRequest.count({ where }),
      canReview ? prisma.inventoryRequest.count({ where: { officeId: user.officeId, status: { in: OPEN }, items: { some: { item: reviewScope } } } }) : 0,
      canRequest
        ? prisma.inventoryItem.findMany({ where: { officeId: user.officeId, isActive: true, category: { isActive: true }, ...requestScope }, include: { category: true }, orderBy: [{ category: { sortOrder: "asc" } }, { name: "asc" }] })
        : [],
    ]);

    const items = requestable.map((i) => ({ id: i.id, name: i.name, unit: i.unit, quantity: Number(i.quantity), categoryName: i.category.name }));
    return { tab, status, page, requests, total, openCount, items };
  },
};
