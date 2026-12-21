// Views for inventory categories and Excel import / export.
import { prisma } from "../../lib/prisma.js";
import { requireOfficeAdmin, requirePermission } from "../../lib/auth.js";
import { PAGE_SIZE, pageFromParams } from "@oms/shared/format.js";

export default {
  "/inventory/categories": async () => {
    const user = await requireOfficeAdmin();
    const categories = await prisma.inventoryCategory.findMany({
      where: { officeId: user.officeId },
      include: { _count: { select: { items: { where: { isActive: true } }, roleAccess: true } } },
      orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
    });
    return { categories };
  },

  "/inventory/excel": async ({ sp }) => {
    const user = await requirePermission("inventory.import_export");
    const page = pageFromParams(sp);
    const where = { officeId: user.officeId };
    const [logs, total] = await Promise.all([
      prisma.inventoryImportLog.findMany({ where, include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
      prisma.inventoryImportLog.count({ where }),
    ]);
    return { page, logs, total };
  },
};
