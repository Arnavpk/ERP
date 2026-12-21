import { prisma } from "./prisma.js";
import { stockWhere } from "./inventory-queries.js";
import { FEATURES, ASSET_CONDITION_LABEL, ASSET_STATUS_LABEL, BOOKING_STATUS_LABEL, CAR_REQUEST_STATUS_LABEL, TRANSACTION_TYPE_LABEL, stockStatus } from "@oms/shared/constants.js";
import { dbDateToISO, formatDateOnly, formatDateTime, isValidISODate, isoToDbDate, timeRangeLabel, todayISO, zonedDayEnd, zonedDayStart } from "@oms/shared/dates.js";
import { fmtQty } from "@oms/shared/format.js";

const STOCK_LABEL = { OK: "In Stock", LOW: "Low Stock", OUT: "Out of Stock" };
const VALUE_LABEL = { ...ASSET_CONDITION_LABEL, ...ASSET_STATUS_LABEL };

/** createdAt range in the office time zone */
export function instantRange(from, to) {
  if (!isValidISODate(from) && !isValidISODate(to)) return undefined;
  return {
    ...(isValidISODate(from) ? { gte: zonedDayStart(from) } : {}),
    ...(isValidISODate(to) ? { lt: zonedDayEnd(to) } : {}),
  };
}

/** @db.Date range */
function dateRange(from, to) {
  if (!isValidISODate(from) && !isValidISODate(to)) return undefined;
  return {
    ...(isValidISODate(from) ? { gte: isoToDbDate(from) } : {}),
    ...(isValidISODate(to) ? { lte: isoToDbDate(to) } : {}),
  };
}

const categoryWhere = (categoryId) => (categoryId ? { item: { categoryId } } : {});

async function usageGrouped({ officeId, from, to, q, categoryId }, by) {
  const where = {
    officeId,
    type: "USAGE",
    ...(instantRange(from, to) ? { createdAt: instantRange(from, to) } : {}),
    ...categoryWhere(categoryId),
    ...(q ? { OR: [{ user: { name: { contains: q, mode: "insensitive" } } }, { item: { name: { contains: q, mode: "insensitive" } } }] } : {}),
  };
  const groups = await prisma.inventoryTransaction.groupBy({
    by,
    where,
    _sum: { quantity: true },
    _count: { _all: true },
    _max: { createdAt: true },
  });
  const itemIds = [...new Set(groups.map((g) => g.itemId))];
  const userIds = [...new Set(groups.map((g) => g.userId).filter(Boolean))];
  const [items, users] = await Promise.all([
    prisma.inventoryItem.findMany({ where: { id: { in: itemIds } }, include: { category: true } }),
    userIds.length ? prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, department: true } }) : [],
  ]);
  const itemMap = Object.fromEntries(items.map((i) => [i.id, i]));
  const userMap = Object.fromEntries(users.map((u) => [u.id, u]));
  return groups.map((g) => ({ ...g, item: itemMap[g.itemId], user: userMap[g.userId] }));
}

export const REPORT_GROUPS = [
  { label: "Inventory", keys: ["usage", "usage-by-employee", "usage-by-category", "stock-levels", "stock-transactions", "low-stock"] },
  { label: "Assets", keys: ["asset-allocation", "asset-maintenance"] },
  { label: FEATURES.travel ? "Meeting rooms & cars" : "Meeting rooms", keys: FEATURES.travel ? ["boardroom", "car-trips"] : ["boardroom"] },
  { label: "Activity", keys: ["activity"] },
];

/**
 * Every report: { label, description, filters: { date, search, category, txnType }, columns, fetch(filters) → rows }.
 * Rows are plain display values, used by both the page and the CSV export.
 */
export const REPORTS = {
  usage: {
    label: "Inventory usage",
    description: "Every item used by employees, with date and time.",
    filters: { date: true, search: "Search employee or item…", category: true },
    columns: [
      { key: "when", label: "Date & time" },
      { key: "employee", label: "Employee" },
      { key: "item", label: "Item" },
      { key: "category", label: "Category" },
      { key: "quantity", label: "Quantity", align: "right" },
      { key: "unit", label: "Unit" },
      { key: "note", label: "Note" },
    ],
    async fetch({ officeId, from, to, q, categoryId, limit }) {
      const rows = await prisma.inventoryTransaction.findMany({
        where: {
          officeId,
          type: "USAGE",
          ...(instantRange(from, to) ? { createdAt: instantRange(from, to) } : {}),
          ...categoryWhere(categoryId),
          ...(q ? { OR: [{ user: { name: { contains: q, mode: "insensitive" } } }, { item: { name: { contains: q, mode: "insensitive" } } }] } : {}),
        },
        include: { user: { select: { name: true } }, item: { include: { category: true } } },
        orderBy: { createdAt: "desc" },
        take: limit,
      });
      return rows.map((r) => ({
        when: formatDateTime(r.createdAt),
        employee: r.user.name,
        item: r.item.name,
        category: r.item.category.name,
        quantity: fmtQty(r.quantity),
        unit: r.item.unit,
        note: r.note || "",
      }));
    },
  },

  "usage-by-employee": {
    label: "Usage by employee",
    description: "Total quantity of each item used by each employee.",
    filters: { date: true, search: "Search employee or item…", category: true },
    columns: [
      { key: "employee", label: "Employee" },
      { key: "department", label: "Department" },
      { key: "item", label: "Item" },
      { key: "category", label: "Category" },
      { key: "total", label: "Total used", align: "right" },
      { key: "unit", label: "Unit" },
      { key: "entries", label: "Entries", align: "right" },
      { key: "last", label: "Last used" },
    ],
    async fetch(f) {
      const groups = await usageGrouped(f, ["userId", "itemId"]);
      return groups
        .sort((a, b) => (a.user?.name || "").localeCompare(b.user?.name || "") || Number(b._sum.quantity) - Number(a._sum.quantity))
        .map((g) => ({
          employee: g.user?.name || "—",
          department: g.user?.department || "",
          item: g.item?.name,
          category: g.item?.category.name,
          total: fmtQty(g._sum.quantity || 0),
          unit: g.item?.unit,
          entries: g._count._all,
          last: formatDateTime(g._max.createdAt),
        }));
    },
  },

  "usage-by-category": {
    label: "Usage by category",
    description: "Consumption per category and item over the selected period.",
    filters: { date: true, search: "Search item…", category: true },
    columns: [
      { key: "category", label: "Category" },
      { key: "item", label: "Item" },
      { key: "total", label: "Total used", align: "right" },
      { key: "unit", label: "Unit" },
      { key: "entries", label: "Entries", align: "right" },
      { key: "inStock", label: "Current stock", align: "right" },
    ],
    async fetch(f) {
      const groups = await usageGrouped({ ...f, q: undefined }, ["itemId"]);
      return groups
        .filter((g) => !f.q || g.item?.name.toLowerCase().includes(f.q.toLowerCase()))
        .sort((a, b) => a.item.category.sortOrder - b.item.category.sortOrder || Number(b._sum.quantity) - Number(a._sum.quantity))
        .map((g) => ({
          category: g.item.category.name,
          item: g.item.name,
          total: fmtQty(g._sum.quantity || 0),
          unit: g.item.unit,
          entries: g._count._all,
          inStock: fmtQty(g.item.quantity),
        }));
    },
  },

  "stock-levels": {
    label: "Current stock levels",
    description: "Live quantity of every active item.",
    filters: { search: "Search item…", category: true },
    columns: [
      { key: "item", label: "Item" },
      { key: "category", label: "Category" },
      { key: "available", label: "Available", align: "right" },
      { key: "unit", label: "Unit" },
      { key: "min", label: "Min. level", align: "right" },
      { key: "status", label: "Status" },
      { key: "location", label: "Location" },
    ],
    async fetch({ officeId, q, categoryId }) {
      const items = await prisma.inventoryItem.findMany({
        where: { officeId, isActive: true, ...(categoryId ? { categoryId } : {}), ...(q ? { name: { contains: q, mode: "insensitive" } } : {}) },
        include: { category: true },
        orderBy: [{ category: { sortOrder: "asc" } }, { name: "asc" }],
      });
      return items.map(itemRow);
    },
  },

  "stock-transactions": {
    label: "Stock additions & deductions",
    description: "Complete stock transaction history: stock in, stock out and usage.",
    filters: { date: true, search: "Search item or person…", category: true, txnType: true },
    columns: [
      { key: "when", label: "Date & time" },
      { key: "type", label: "Type" },
      { key: "item", label: "Item" },
      { key: "change", label: "Change", align: "right" },
      { key: "balance", label: "Balance after", align: "right" },
      { key: "by", label: "By" },
      { key: "note", label: "Note" },
    ],
    async fetch({ officeId, from, to, q, categoryId, txnType, limit }) {
      const rows = await prisma.inventoryTransaction.findMany({
        where: {
          officeId,
          ...(TRANSACTION_TYPE_LABEL[txnType] ? { type: txnType } : {}),
          ...(instantRange(from, to) ? { createdAt: instantRange(from, to) } : {}),
          ...categoryWhere(categoryId),
          ...(q ? { OR: [{ user: { name: { contains: q, mode: "insensitive" } } }, { item: { name: { contains: q, mode: "insensitive" } } }] } : {}),
        },
        include: { user: { select: { name: true } }, item: true },
        orderBy: { createdAt: "desc" },
        take: limit,
      });
      return rows.map((r) => ({
        when: formatDateTime(r.createdAt),
        type: TRANSACTION_TYPE_LABEL[r.type],
        item: r.item.name,
        change: `${r.type === "STOCK_IN" ? "+" : "-"}${fmtQty(r.quantity)} ${r.item.unit}`,
        balance: fmtQty(r.balanceAfter),
        by: r.user.name,
        note: r.note || "",
      }));
    },
  },

  "low-stock": {
    label: "Low stock",
    description: "Items at or below their minimum stock level — reorder list.",
    filters: { category: true },
    columns: [
      { key: "item", label: "Item" },
      { key: "category", label: "Category" },
      { key: "available", label: "Available", align: "right" },
      { key: "unit", label: "Unit" },
      { key: "min", label: "Min. level", align: "right" },
      { key: "status", label: "Status" },
      { key: "location", label: "Location" },
    ],
    async fetch({ officeId, categoryId }) {
      const items = await prisma.inventoryItem.findMany({
        where: { officeId, isActive: true, ...(categoryId ? { categoryId } : {}), ...stockWhere("attention") },
        include: { category: true },
        orderBy: [{ quantity: "asc" }, { name: "asc" }],
      });
      return items.map(itemRow);
    },
  },

  "asset-allocation": {
    label: "Asset allocation",
    description: "Which employee has which asset, including returns. Date filter applies to the assignment date.",
    filters: { date: true, search: "Search asset or employee…" },
    columns: [
      { key: "assetTag", label: "Asset ID" },
      { key: "asset", label: "Asset" },
      { key: "category", label: "Category" },
      { key: "employee", label: "Employee" },
      { key: "assigned", label: "Assigned" },
      { key: "expected", label: "Expected return" },
      { key: "returned", label: "Returned" },
      { key: "condition", label: "Condition out → in" },
      { key: "state", label: "State" },
    ],
    async fetch({ officeId, from, to, q, limit }) {
      const today = todayISO();
      const rows = await prisma.assetAssignment.findMany({
        where: {
          asset: { officeId },
          ...(dateRange(from, to) ? { assignedAt: dateRange(from, to) } : {}),
          ...(q ? { AND: [{ OR: [{ user: { name: { contains: q, mode: "insensitive" } } }, { asset: { name: { contains: q, mode: "insensitive" } } }, { asset: { assetTag: { contains: q, mode: "insensitive" } } }] }] } : {}),
        },
        include: { asset: { include: { category: true } }, user: { select: { name: true } } },
        orderBy: [{ returnedAt: { sort: "asc", nulls: "first" } }, { assignedAt: "desc" }],
        take: limit,
      });
      return rows.map((r) => {
        const expected = r.expectedReturnDate ? dbDateToISO(r.expectedReturnDate) : null;
        const overdue = !r.returnedAt && expected && expected < today;
        return {
          assetTag: r.asset.assetTag,
          asset: r.asset.name,
          category: r.asset.category.name,
          employee: r.user.name,
          assigned: formatDateOnly(r.assignedAt),
          expected: expected ? formatDateOnly(expected) : "",
          returned: r.returnedAt ? formatDateOnly(r.returnedAt) : "",
          condition: `${ASSET_CONDITION_LABEL[r.conditionAtAssignment]}${r.conditionAtReturn ? ` → ${ASSET_CONDITION_LABEL[r.conditionAtReturn]}` : ""}`,
          state: r.returnedAt ? "Returned" : overdue ? "Overdue" : "With employee",
        };
      });
    },
  },

  "asset-maintenance": {
    label: "Asset maintenance history",
    description: "Condition and status changes — damage, maintenance and repairs.",
    filters: { date: true, search: "Search asset…" },
    columns: [
      { key: "when", label: "Date & time" },
      { key: "assetTag", label: "Asset ID" },
      { key: "asset", label: "Asset" },
      { key: "change", label: "Change" },
      { key: "details", label: "Details" },
      { key: "by", label: "By" },
    ],
    async fetch({ officeId, from, to, q, limit }) {
      const rows = await prisma.assetEvent.findMany({
        where: {
          asset: { officeId },
          type: { in: ["CONDITION_CHANGED", "STATUS_CHANGED"] },
          ...(instantRange(from, to) ? { createdAt: instantRange(from, to) } : {}),
          ...(q ? { AND: [{ OR: [{ asset: { name: { contains: q, mode: "insensitive" } } }, { asset: { assetTag: { contains: q, mode: "insensitive" } } }] }] } : {}),
        },
        include: { asset: true, user: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: limit,
      });
      return rows.map((r) => ({
        when: formatDateTime(r.createdAt),
        assetTag: r.asset.assetTag,
        asset: r.asset.name,
        change: `${VALUE_LABEL[r.fromValue] || r.fromValue || "—"} → ${VALUE_LABEL[r.toValue] || r.toValue || "—"}`,
        details: r.description,
        by: r.user.name,
      }));
    },
  },

  boardroom: {
    label: "Meeting room booking history",
    description: "All booking requests and their outcome. Date filter applies to the meeting date.",
    filters: { date: true, search: "Search title or employee…" },
    columns: [
      { key: "date", label: "Meeting date" },
      { key: "time", label: "Time" },
      { key: "room", label: "Room" },
      { key: "title", label: "Title" },
      { key: "requestedBy", label: "Requested by" },
      { key: "attendees", label: "Attendees", align: "right" },
      { key: "status", label: "Status" },
      { key: "reviewedBy", label: "Reviewed by" },
      { key: "reason", label: "Reason / note" },
      { key: "requestedAt", label: "Requested at" },
    ],
    async fetch({ officeId, from, to, q, limit }) {
      const rows = await prisma.meetingRoomBooking.findMany({
        where: {
          officeId,
          ...(dateRange(from, to) ? { date: dateRange(from, to) } : {}),
          ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { user: { name: { contains: q, mode: "insensitive" } } }] } : {}),
        },
        include: { user: { select: { name: true } }, reviewedBy: { select: { name: true } }, room: { select: { name: true } } },
        orderBy: [{ date: "desc" }, { startMinute: "desc" }],
        take: limit,
      });
      return rows.map((r) => ({
        date: formatDateOnly(r.date),
        time: timeRangeLabel(r.startMinute, r.endMinute),
        room: r.room.name,
        title: r.title,
        requestedBy: r.type === "BLOCKED" ? `${r.user.name} (block)` : r.user.name,
        attendees: r.type === "BLOCKED" ? "" : r.attendees,
        status: r.type === "BLOCKED" && r.status === "APPROVED" ? "Blocked" : BOOKING_STATUS_LABEL[r.status],
        reviewedBy: r.reviewedBy?.name || "",
        reason: r.rejectionReason || r.cancellationReason || r.notes || "",
        requestedAt: formatDateTime(r.createdAt),
      }));
    },
  },

  "car-trips": {
    label: "Car trips",
    description: "All car requests, assigned cars and drivers. Date filter applies to the trip date.",
    filters: { date: true, search: "Search employee, car or place…" },
    columns: [
      { key: "date", label: "Trip date" },
      { key: "time", label: "Time" },
      { key: "employee", label: "Employee" },
      { key: "route", label: "Pickup → Drop" },
      { key: "passengers", label: "Passengers", align: "right" },
      { key: "purpose", label: "Purpose" },
      { key: "status", label: "Status" },
      { key: "car", label: "Car" },
      { key: "driver", label: "Driver" },
      { key: "whatsapp", label: "WhatsApp sent" },
      { key: "reason", label: "Reason / note" },
    ],
    async fetch({ officeId, from, to, q, limit }) {
      const rows = await prisma.carRequest.findMany({
        where: {
          officeId,
          ...(dateRange(from, to) ? { date: dateRange(from, to) } : {}),
          ...(q
            ? {
              OR: [
                { user: { name: { contains: q, mode: "insensitive" } } },
                { car: { name: { contains: q, mode: "insensitive" } } },
                { car: { registrationNumber: { contains: q, mode: "insensitive" } } },
                { pickupLocation: { contains: q, mode: "insensitive" } },
                { dropLocation: { contains: q, mode: "insensitive" } },
                { driverName: { contains: q, mode: "insensitive" } },
              ],
            }
            : {}),
        },
        include: { user: { select: { name: true } }, car: true },
        orderBy: [{ date: "desc" }, { startMinute: "desc" }],
        take: limit,
      });
      return rows.map((r) => ({
        date: formatDateOnly(r.date),
        time: timeRangeLabel(r.startMinute, r.endMinute),
        employee: r.user.name,
        route: `${r.pickupLocation} → ${r.dropLocation}`,
        passengers: r.passengers,
        purpose: r.purpose,
        status: CAR_REQUEST_STATUS_LABEL[r.status],
        car: r.car ? `${r.car.name} (${r.car.registrationNumber})` : "",
        driver: r.driverName ? `${r.driverName}${r.driverPhone ? `, ${r.driverPhone}` : ""}` : "",
        whatsapp: r.whatsappSentAt ? formatDateTime(r.whatsappSentAt) : "",
        reason: r.rejectionReason || r.cancellationReason || r.adminNote || "",
      }));
    },
  },

  activity: {
    label: "Activity history",
    description: "Audit log of every important action in the system.",
    filters: { date: true, search: "Search activity or person…" },
    columns: [
      { key: "when", label: "Date & time" },
      { key: "user", label: "User" },
      { key: "action", label: "Action" },
      { key: "description", label: "Description" },
    ],
    async fetch({ officeId, from, to, q, limit }) {
      const rows = await prisma.auditLog.findMany({
        where: {
          officeId,
          ...(instantRange(from, to) ? { createdAt: instantRange(from, to) } : {}),
          ...(q ? { OR: [{ description: { contains: q, mode: "insensitive" } }, { user: { name: { contains: q, mode: "insensitive" } } }, { action: { contains: q, mode: "insensitive" } }] } : {}),
        },
        include: { user: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: limit,
      });
      return rows.map((r) => ({
        when: formatDateTime(r.createdAt),
        user: r.user?.name || "System",
        action: r.action.replaceAll("_", " ").toLowerCase().replace(/^./, (c) => c.toUpperCase()),
        description: r.description,
      }));
    },
  },
};

function itemRow(i) {
  const status = stockStatus(i.quantity, i.minStockLevel);
  return {
    item: i.name,
    category: i.category.name,
    available: fmtQty(i.quantity),
    unit: i.unit,
    min: fmtQty(i.minStockLevel),
    status: STOCK_LABEL[status],
    location: i.location || "",
  };
}

/**
 * Filters from the URL. For office users `officeId` always comes from the signed-in user, never
 * from the URL. The Super Admin works across offices: `office` in the URL picks one, otherwise the
 * report covers every office.
 */
export function reportFilters(sp, officeId, { acrossOffices = false } = {}) {
  const get = (k) => (Array.isArray(sp?.[k]) ? sp[k][0] : sp?.[k]) || "";
  if (acrossOffices) officeId = Number(get("office")) || undefined;
  else if (!officeId) throw new Error("reportFilters requires the user's officeId");
  return {
    officeId,
    from: get("from"),
    to: get("to"),
    q: get("q").trim(),
    // Categories belong to one office, so the filter only applies once an office is chosen.
    categoryId: officeId ? Number(get("category")) || undefined : undefined,
    txnType: get("txn"),
  };
}

export function toCSV(columns, rows) {
  const esc = (v) => {
    let s = v === null || v === undefined ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
    return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const lines = [columns.map((c) => esc(c.label)).join(","), ...rows.map((r) => columns.map((c) => esc(r[c.key])).join(","))];
  return "﻿" + lines.join("\r\n");
}
