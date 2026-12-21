// Views for the asset pages.
import { prisma } from "../../lib/prisma.js";
import { can, categoryScope, requireOfficeAdmin, requireOfficeMember, requirePermission } from "../../lib/auth.js";
import { notFound } from "../../lib/http-errors.js";
import { assetInclude, getActiveEmployees, getAssetCategories, serializeAsset } from "../../lib/asset-queries.js";
import { ASSET_STATUSES } from "@oms/shared/constants.js";
import { todayISO } from "@oms/shared/dates.js";
import { param, PAGE_SIZE, pageFromParams } from "@oms/shared/format.js";

const ASSET_KEYS = ["assets.view", "assets.create", "assets.edit", "assets.delete", "assets.assign", "assets.unassign", "assets.transfer"];
const ASSIGNMENT_KEYS = ["assets.view", "assets.assign", "assets.unassign", "assets.transfer"];
const EVENT_TYPES = ["CREATED", "UPDATED", "ASSIGNED", "RETURNED", "TRANSFERRED", "CONDITION_CHANGED", "STATUS_CHANGED", "ARCHIVED", "RESTORED"];

export default {
  "/assets": async ({ sp }) => {
    const user = await requirePermission(...ASSET_KEYS);
    const officeId = user.officeId;
    const scope = categoryScope(user, ASSET_KEYS);
    const group = param(sp, "group");
    const q = param(sp, "q").trim();
    const status = param(sp, "status");
    const categoryId = Number(param(sp, "category")) || undefined;
    const archived = group === "archived";

    const where = {
      officeId,
      ...scope,
      isActive: !archived,
      ...(group && !archived ? { category: { group } } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(ASSET_STATUSES.includes(status) ? { status } : {}),
      ...(q
        ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { assetTag: { contains: q, mode: "insensitive" } },
            { serialNumber: { contains: q, mode: "insensitive" } },
            { brandModel: { contains: q, mode: "insensitive" } },
            { location: { contains: q, mode: "insensitive" } },
            { assignments: { some: { returnedAt: null, user: { name: { contains: q, mode: "insensitive" } } } } },
          ],
        }
        : {}),
    };

    const [assets, categories, employees, groupCounts, archivedCount] = await Promise.all([
      prisma.asset.findMany({ where, include: assetInclude, orderBy: [{ category: { sortOrder: "asc" } }, { assetTag: "asc" }] }),
      getAssetCategories(user.officeId),
      getActiveEmployees(officeId),
      prisma.asset.findMany({ where: { officeId, ...scope, isActive: true }, select: { category: { select: { group: true } } } }),
      prisma.asset.count({ where: { officeId, ...scope, isActive: false } }),
    ]);
    const rows = assets.map(serializeAsset);
    return { rows, categories, employees, groupCounts, archivedCount };
  },

  "/assets/:id": async ({ params }) => {
    const user = await requirePermission(...ASSET_KEYS);
    const assetId = Number(params.id);
    if (!Number.isInteger(assetId)) notFound();

    const record = await prisma.asset.findFirst({ where: { id: assetId, officeId: user.officeId }, include: assetInclude });
    if (!record) notFound();
    // Category limits: someone allowed only some categories can't open the others by URL.
    if (!ASSET_KEYS.some((k) => can(user, k, { categoryId: record.categoryId }))) notFound();
    const asset = serializeAsset(record);

    const [assignments, events, categories, employees] = await Promise.all([
      prisma.assetAssignment.findMany({
        where: { assetId },
        include: { user: { select: { name: true } }, assignedBy: { select: { name: true } } },
        orderBy: [{ assignedAt: "desc" }, { id: "desc" }],
      }),
      prisma.assetEvent.findMany({ where: { assetId }, include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
      getAssetCategories(user.officeId),
      getActiveEmployees(user.officeId),
    ]);
    return { asset, assignments, events, categories, employees };
  },

  "/assets/assignments": async ({ sp }) => {
    const user = await requirePermission(...ASSIGNMENT_KEYS);
    const q = param(sp, "q").trim();
    const categoryId = Number(param(sp, "category")) || undefined;
    const overdue = param(sp, "due") === "overdue";
    const page = pageFromParams(sp);
    const today = todayISO();
    const scope = categoryScope(user, ASSIGNMENT_KEYS);

    const where = {
      returnedAt: null,
      asset: { officeId: user.officeId, isActive: true, ...scope, ...(categoryId ? { categoryId } : {}) },
      ...(overdue ? { expectedReturnDate: { lt: new Date(`${today}T00:00:00Z`) } } : {}),
      ...(q
        ? { OR: [{ user: { name: { contains: q, mode: "insensitive" } } }, { asset: { assetTag: { contains: q, mode: "insensitive" } } }, { asset: { name: { contains: q, mode: "insensitive" } } }, { asset: { serialNumber: { contains: q, mode: "insensitive" } } }] }
        : {}),
    };
    const [rows, total, categories, employees] = await Promise.all([
      prisma.assetAssignment.findMany({
        where,
        include: { user: { select: { id: true, name: true, department: true } }, assignedBy: { select: { name: true } }, transferredFrom: { include: { user: { select: { name: true } } } }, asset: { include: assetInclude } },
        orderBy: { assignedAt: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.assetAssignment.count({ where }),
      getAssetCategories(user.officeId),
      getActiveEmployees(user.officeId),
    ]);
    const visibleCats = categories.filter((c) => !scope.categoryId || scope.categoryId.in.includes(c.id));
    return { page, rows, total, employees, visibleCats };
  },

  "/assets/categories": async () => {
    const user = await requireOfficeAdmin();
    const categories = await prisma.assetCategory.findMany({
      where: { officeId: user.officeId },
      include: { _count: { select: { assets: { where: { isActive: true } }, roleAccess: true } } },
      orderBy: [{ isActive: "desc" }, { group: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    });
    return { categories };
  },

  "/assets/history": async ({ sp }) => {
    const user = await requirePermission("assets.view");
    const q = param(sp, "q").trim();
    const type = param(sp, "type");
    const categoryId = Number(param(sp, "category")) || undefined;
    const page = pageFromParams(sp);
    const scope = categoryScope(user, ["assets.view"]);
    const where = {
      asset: { officeId: user.officeId, ...scope, ...(categoryId ? { categoryId } : {}) },
      ...(EVENT_TYPES.includes(type) ? { type } : {}),
      ...(q ? { OR: [{ description: { contains: q, mode: "insensitive" } }, { asset: { assetTag: { contains: q, mode: "insensitive" } } }, { asset: { name: { contains: q, mode: "insensitive" } } }] } : {}),
    };
    const [events, total, categories] = await Promise.all([
      prisma.assetEvent.findMany({ where, include: { asset: { select: { id: true, name: true, assetTag: true } }, user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
      prisma.assetEvent.count({ where }),
      getAssetCategories(user.officeId),
    ]);
    const visibleCats = categories.filter((c) => !scope.categoryId || scope.categoryId.in.includes(c.id));
    return { page, events, total, visibleCats };
  },

  "/my-assets": async () => {
    const user = await requireOfficeMember();
    // Always scoped to the signed-in user — employees only ever see their own assignments.
    const assignments = await prisma.assetAssignment.findMany({
      where: { userId: user.id },
      include: { asset: { include: { category: true } } },
      orderBy: [{ assignedAt: "desc" }, { id: "desc" }],
    });
    return { assignments };
  },
};
