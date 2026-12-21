import Link from "next/link";
import { Download, FileBarChart } from "lucide-react";
import { can, isSuperAdmin, requireUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { param, cn } from "@/lib/utils";
import { REPORT_GROUPS, REPORTS, reportFilters } from "@/lib/reports";
import { getInventoryCategories } from "@/lib/inventory-queries";
import { TRANSACTION_TYPE_LABEL } from "@/lib/constants";
import { PageHeader } from "@/components/common/page-header";
import { FilterBar } from "@/components/common/filter-bar";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Reports" };

const DISPLAY_LIMIT = 500;

export default async function ReportsPage({ searchParams }) {
  const user = await requireUser();
  const superAdmin = isSuperAdmin(user);
  if (!superAdmin && !can(user, "reports.view")) redirect("/dashboard?denied=1");
  const canExport = superAdmin || can(user, "reports.export");
  const sp = await searchParams;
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
  const truncated = rows.length > DISPLAY_LIMIT;
  const shown = rows.slice(0, DISPLAY_LIMIT);

  const exportParams = new URLSearchParams({ type });
  for (const k of ["office", "from", "to", "q", "category", "txn"]) if (param(sp, k)) exportParams.set(k, param(sp, k));

  const selectFilters = [];
  if (superAdmin) {
    selectFilters.push({
      name: "office",
      label: "All offices",
      options: offices.map((o) => ({ value: String(o.id), label: o.location ? `${o.name} (${o.location.brand.name} · ${o.location.name})` : o.name })),
    });
  }
  if (report.filters.category && filters.officeId) selectFilters.push({ name: "category", label: "All categories", options: categories.map((c) => ({ value: String(c.id), label: c.name })) });
  if (report.filters.txnType) selectFilters.push({ name: "txn", label: "All transaction types", options: Object.entries(TRANSACTION_TYPE_LABEL).map(([value, label]) => ({ value, label })) });

  return (
    <>
      <PageHeader
        title="Reports"
        description={superAdmin ? "Across every office. Pick an office to narrow down, then export to CSV." : "Filter, review and export to CSV."}
        actions={
          canExport ? (
            <Button asChild variant="outline">
              <a href={`/api/reports/export?${exportParams}`} download>
                <Download /> Export CSV
              </a>
            </Button>
          ) : null
        }
      />

      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <nav className="flex gap-4 overflow-x-auto lg:flex-col lg:gap-5">
          {REPORT_GROUPS.map((g) => (
            <div key={g.label} className="flex shrink-0 gap-1 lg:flex-col">
              <p className="hidden px-3 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground lg:block">{g.label}</p>
              {g.keys.map((k) => (
                <Link
                  key={k}
                  href={`/reports?type=${k}`}
                  scroll={false}
                  className={cn(
                    "whitespace-nowrap rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground",
                    k === type && "bg-white font-medium text-foreground shadow-xs ring-1 ring-border"
                  )}
                >
                  {REPORTS[k].label}
                </Link>
              ))}
            </div>
          ))}
        </nav>

        <div className="min-w-0">
          <div className="mb-3">
            <h2 className="font-semibold">{report.label}</h2>
            <p className="text-sm text-muted-foreground">{report.description}</p>
          </div>
          <Card>
            {(report.filters.search || report.filters.date || selectFilters.length > 0) && (
              <div className="border-b p-3">
                <FilterBar key={type} placeholder={report.filters.search || "Search…"} showSearch={!!report.filters.search} dateRange={!!report.filters.date} filters={selectFilters} />
              </div>
            )}
            {shown.length === 0 ? (
              <EmptyState icon={FileBarChart} title="No records for these filters" description="Try widening the date range or clearing the search." />
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      {report.columns.map((c) => (
                        <TableHead key={c.key} className={c.align === "right" ? "text-right" : undefined}>
                          {c.label}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shown.map((r, i) => (
                      <TableRow key={i}>
                        {report.columns.map((c, ci) => (
                          <TableCell
                            key={c.key}
                            className={cn(
                              c.align === "right" && "text-right tabular-nums",
                              ci === 0 && "whitespace-nowrap",
                              (r[c.key] === "Low Stock" || r[c.key] === "Overdue") && "font-medium text-amber-700",
                              r[c.key] === "Out of Stock" && "font-medium text-red-700"
                            )}
                          >
                            {r[c.key] === "" || r[c.key] == null ? <span className="text-muted-foreground">—</span> : r[c.key]}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="border-t px-3 py-3 text-sm text-muted-foreground">
                  {truncated ? `Showing the first ${DISPLAY_LIMIT} records.${canExport ? " Export CSV to get all of them." : ""}` : `${shown.length} record${shown.length === 1 ? "" : "s"}`}
                </div>
              </>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
