// The dashboard: one view, three shapes (Super Admin, office Admin, everyone else).
import { prisma } from "../../lib/prisma.js";
import { can, canAny, isOfficeAdmin, isSuperAdmin, requireUser } from "../../lib/auth.js";
import { getInventoryCategories, stockWhere } from "../../lib/inventory-queries.js";
import { getAssetCategories } from "../../lib/asset-queries.js";
import { todayISO } from "@oms/shared/dates.js";

async function superAdminData() {
  const [brands, locations, offices, admins, users, unassigned, unmapped, recent] = await Promise.all([
    prisma.brand.count({ where: { isActive: true } }),
    prisma.location.count({ where: { isActive: true } }),
    prisma.office.count({ where: { isActive: true } }),
    prisma.adminAssignment.count({ where: { isActive: true } }),
    prisma.user.count({ where: { isActive: true, systemRole: { not: "SUPER_ADMIN" } } }),
    prisma.office.findMany({
      where: { isActive: true, adminAssignments: { none: { isActive: true } } },
      select: { id: true, name: true, location: { select: { name: true, brand: { select: { name: true } } } } },
      orderBy: { name: "asc" },
      take: 8,
    }),
    prisma.office.count({ where: { locationId: null } }),
    prisma.auditLog.findMany({ include: { user: { select: { name: true } }, office: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 8 }),
  ]);
  return { brands, locations, offices, admins, users, unassigned, unmapped, recent };
}

async function adminData(user) {
  const officeId = user.officeId;
  const [
    totalItems,
    attentionCount,
    totalAssets,
    availableAssets,
    assignedAssets,
    pendingCount,
    recentUsage,
    recentStock,
    recentAssignments,
    pending,
    lowStock,
    invCategories,
    assetCategories,
    activeItems,
  ] = await Promise.all([
    prisma.inventoryItem.count({ where: { officeId, isActive: true } }),
    prisma.inventoryItem.count({ where: { officeId, isActive: true, ...stockWhere("attention") } }),
    prisma.asset.count({ where: { officeId, isActive: true } }),
    prisma.asset.count({ where: { officeId, isActive: true, status: "AVAILABLE" } }),
    prisma.asset.count({ where: { officeId, isActive: true, status: "ASSIGNED" } }),
    prisma.meetingRoomBooking.count({ where: { officeId, status: "PENDING" } }),
    prisma.inventoryTransaction.findMany({ where: { officeId, type: "USAGE" }, include: { item: true, user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.inventoryTransaction.findMany({ where: { officeId, type: { in: ["STOCK_IN", "STOCK_OUT"] } }, include: { item: true }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.assetAssignment.findMany({ where: { asset: { officeId } }, include: { asset: true, user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.meetingRoomBooking.findMany({ where: { officeId, status: "PENDING" }, include: { user: { select: { name: true } } }, orderBy: [{ date: "asc" }, { startMinute: "asc" }], take: 4 }),
    prisma.inventoryItem.findMany({ where: { officeId, isActive: true, ...stockWhere("attention") }, include: { category: true }, orderBy: { quantity: "asc" }, take: 8 }),
    getInventoryCategories(officeId),
    getAssetCategories(officeId),
    prisma.inventoryItem.findMany({ where: { officeId, isActive: true }, include: { category: true }, orderBy: { name: "asc" } }),
  ]);
  return { totalItems, attentionCount, totalAssets, availableAssets, assignedAssets, pendingCount, recentUsage, recentStock, recentAssignments, pending, lowStock, invCategories, assetCategories, activeItems };
}

async function employeeData(user) {
  const today = todayISO();
  const canRequestItems = can(user, "inventory.request");
  const canBook = can(user, "meeting_rooms.request");
  const canReview = canAny(user, ["meeting_rooms.approve", "meeting_rooms.manage"]);
  const [usage, requests, assetCount, upcoming, pendingReview] = await Promise.all([
    canRequestItems ? prisma.inventoryTransaction.findMany({ where: { userId: user.id, type: "USAGE" }, include: { item: true }, orderBy: { createdAt: "desc" }, take: 5 }) : [],
    canBook ? prisma.meetingRoomBooking.findMany({ where: { userId: user.id, type: "MEETING" }, orderBy: { createdAt: "desc" }, take: 5 }) : [],
    prisma.assetAssignment.count({ where: { userId: user.id, returnedAt: null } }),
    canBook ? prisma.meetingRoomBooking.count({ where: { userId: user.id, status: "APPROVED", date: { gte: new Date(`${today}T00:00:00Z`) } } }) : 0,
    canReview ? prisma.meetingRoomBooking.count({ where: { officeId: user.officeId, status: "PENDING", type: "MEETING" } }) : 0,
  ]);
  return { usage, requests, assetCount, upcoming, pendingReview };
}

export default {
  "/dashboard": async () => {
    const user = await requireUser();
    if (isSuperAdmin(user)) return superAdminData();
    return isOfficeAdmin(user) ? adminData(user) : employeeData(user);
  },
};
