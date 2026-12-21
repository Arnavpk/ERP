// The reports page: the report catalogue (labels, filters, columns) plus the chosen report's rows.
import { prisma } from "../../lib/prisma.js";
import { can, isSuperAdmin, requireUser } from "../../lib/auth.js";
import { redirect } from "../../lib/http-errors.js";
import { getInventoryCategories } from "../../lib/inventory-queries.js";
import { REPORT_GROUPS, REPORTS, reportFilters } from "../../lib/reports.js";
import { param } from "@oms/shared/format.js";

const DISPLAY_LIMIT = 500;
const catalog = {
  groups: REPORT_GROUPS,
  reports: Object.fromEntries(Object.entries(REPORTS).map(([key, { label, description, filters, columns }]) => [key, { label, description, filters, columns }])),
};

export default {
  "/reports": async ({ sp }) => {
    const user = await requireUser();
    const superAdmin = isSuperAdmin(user);
    if (!superAdmin && !can(user, "reports.view")) redirect("/dashboard?denied=1");
    const type = REPORTS[param(sp, "type")] ? param(sp, "type") : "usage";
    const report = REPORTS[type];
    const filters = reportFilters(sp, user.officeId, { acrossOffices: superAdmin });
    const [rows, categories, offices] = await Promise.all([
      report.fetch({ ...filters, limit: DISPLAY_LIMIT + 1 }),
      filters.officeId ? getInventoryCategories(filters.officeId) : [],
      superAdmin
        ? prisma.office.findMany({ select: { id: true, name: true, location: { select: { name: true, brand: { select: { name: true } } } } }, orderBy: { name: "asc" } })
        : [],
    ]);
    return { catalog, type, rows, categories, offices, filters };
  },
};
