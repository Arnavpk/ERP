// Plain JSON / file endpoints used directly by the browser (through the frontend's /api rewrite).
import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { can, categoryScope, getCurrentUser, isSuperAdmin } from "../lib/auth.js";
import { formatDateTime, todayISO } from "@oms/shared/dates.js";
import { buildInventoryWorkbook } from "../lib/inventory-excel.js";
import { logActivity } from "../lib/notify.js";
import { REPORTS, reportFilters, toCSV } from "../lib/reports.js";

export const filesRouter = Router();

filesRouter.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

/** The bell in the header: latest 15 notifications + unread count. */
filesRouter.get("/notifications", async (_req, res) => {
  const user = await getCurrentUser();
  if (!user) return res.status(401).json({ error: "Unauthorized" });

  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 15 }),
    prisma.notification.count({ where: { userId: user.id, isRead: false } }),
  ]);
  res.json({
    unread,
    items: items.map((n) => ({ id: n.id, title: n.title, message: n.message, type: n.type, link: n.link, isRead: n.isRead, time: formatDateTime(n.createdAt) })),
  });
});

/** Downloads the office's inventory as .xlsx, straight from the database (categories the user may see). */
filesRouter.get("/inventory/export", async (_req, res) => {
  const user = await getCurrentUser();
  if (!user) return res.status(401).json({ error: "Unauthorized" });
  if (!can(user, "inventory.import_export")) return res.status(403).json({ error: "Forbidden" });

  const scope = categoryScope(user, ["inventory.import_export"]);
  const [items, categories] = await Promise.all([
    prisma.inventoryItem.findMany({ where: { officeId: user.officeId, ...scope }, include: { category: true }, orderBy: [{ category: { sortOrder: "asc" } }, { name: "asc" }] }),
    prisma.inventoryCategory.findMany({ where: { officeId: user.officeId, isActive: true, ...(scope.categoryId ? { id: scope.categoryId } : {}) }, orderBy: { sortOrder: "asc" } }),
  ]);
  const buffer = await buildInventoryWorkbook({ officeName: user.office.name, items, categories });
  const fileName = `inventory-${user.office.name.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase()}-${todayISO()}.xlsx`;
  await prisma.inventoryImportLog.create({ data: { officeId: user.officeId, userId: user.id, direction: "EXPORT", fileName, status: "COMPLETED", totalRows: items.length } });
  await logActivity(prisma, { officeId: user.officeId, userId: user.id, action: "INVENTORY_EXPORTED", entityType: "InventoryItem", description: `Exported ${items.length} inventory items to Excel` });
  res
    .set({ "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${fileName}"` })
    .send(buffer);
});

/** Any report as CSV (Super Admin across offices, everyone else their own office). */
filesRouter.get("/reports/export", async (req, res) => {
  const user = await getCurrentUser();
  if (!user) return res.status(401).json({ error: "Unauthorized" });
  if (!isSuperAdmin(user) && !can(user, "reports.export")) return res.status(403).json({ error: "Forbidden" });

  const sp = Object.fromEntries(new URLSearchParams(req.originalUrl.split("?")[1] || "").entries());
  const report = REPORTS[sp.type];
  if (!report) return res.status(400).json({ error: "Unknown report" });

  const rows = await report.fetch({ ...reportFilters(sp, user.officeId, { acrossOffices: isSuperAdmin(user) }), limit: 50000 });
  const filename = `${sp.type}-${todayISO()}.csv`;
  res.set({ "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"` }).send(toCSV(report.columns, rows));
});
