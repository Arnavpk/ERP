import { Download, FileSpreadsheet } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { Pagination, PAGE_SIZE, pageFromParams } from "@/components/common/pagination";
import { ExcelImport } from "@/components/inventory/excel-import";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Excel import / export" };

const STATUS_VARIANT = { COMPLETED: "success", PARTIAL: "warning", FAILED: "danger" };
const STATUS_LABEL = { COMPLETED: "Completed", PARTIAL: "Partly applied", FAILED: "Failed" };

export default async function InventoryExcelPage({ searchParams }) {
  const user = await requirePermission("inventory.import_export");
  const page = pageFromParams(await searchParams);
  const where = { officeId: user.officeId };
  const [logs, total] = await Promise.all([
    prisma.inventoryImportLog.findMany({ where, include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.inventoryImportLog.count({ where }),
  ]);

  return (
    <>
      <PageHeader title="Excel import / export" description="Work on inventory in Excel. The database stays the master copy: exports always reflect the live stock, and imports are validated before anything is saved." />
      <div className="mb-6 grid gap-4 lg:grid-cols-[1fr_2fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Download className="size-4" /> Export to Excel
            </CardTitle>
            <CardDescription>Downloads every item you can manage, with dropdowns for category, unit and status, and an Instructions sheet.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <a href="/api/inventory/export">
                <FileSpreadsheet /> Download inventory.xlsx
              </a>
            </Button>
          </CardContent>
        </Card>
        <ExcelImport />
      </div>

      <h2 className="mb-3 text-base font-semibold">History</h2>
      <Card>
        {logs.length === 0 ? (
          <EmptyState icon={FileSpreadsheet} title="No imports or exports yet" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>File</TableHead>
                <TableHead className="hidden md:table-cell">By</TableHead>
                <TableHead className="text-right">Rows</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Added / updated / failed</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(l.createdAt)}</TableCell>
                  <TableCell>{l.direction === "IMPORT" ? "Import" : "Export"}</TableCell>
                  <TableCell className="max-w-56 truncate">{l.fileName}</TableCell>
                  <TableCell className="hidden md:table-cell">{l.user.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{l.totalRows}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">{l.direction === "IMPORT" ? `${l.createdCount} / ${l.updatedCount} / ${l.failedCount}` : "—"}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[l.status]}>{STATUS_LABEL[l.status]}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Pagination page={page} total={total} basePath="/inventory/excel" />
      </Card>
    </>
  );
}
