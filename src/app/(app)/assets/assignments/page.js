import Link from "next/link";
import { UserCheck } from "lucide-react";
import { categoryScope, requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { param } from "@/lib/utils";
import { dbDateToISO, formatDateOnly, todayISO } from "@/lib/dates";
import { assetInclude, assetPerms, getActiveEmployees, getAssetCategories, serializeAsset } from "@/lib/asset-queries";
import { PageHeader } from "@/components/common/page-header";
import { FilterBar } from "@/components/common/filter-bar";
import { EmptyState } from "@/components/common/empty-state";
import { ConditionBadge } from "@/components/common/status-badges";
import { Pagination, PAGE_SIZE, pageFromParams } from "@/components/common/pagination";
import { AssetRowActions } from "@/components/assets/asset-row-actions";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Asset assignments" };

const KEYS = ["assets.view", "assets.assign", "assets.unassign", "assets.transfer"];

export default async function AssetAssignmentsPage({ searchParams }) {
  const user = await requirePermission(...KEYS);
  const sp = await searchParams;
  const q = param(sp, "q").trim();
  const categoryId = Number(param(sp, "category")) || undefined;
  const overdue = param(sp, "due") === "overdue";
  const page = pageFromParams(sp);
  const today = todayISO();
  const scope = categoryScope(user, KEYS);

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

  return (
    <>
      <PageHeader title="Asset assignments" description="Everything currently with an employee. Return or transfer from here; past assignments stay in the asset's history." />
      <Card>
        <div className="border-b p-3">
          <FilterBar
            placeholder="Search employee, asset ID, serial…"
            filters={[
              { name: "category", label: "All categories", options: visibleCats.filter((c) => c.assignable).map((c) => ({ value: String(c.id), label: c.name })) },
              { name: "due", label: "Any return date", options: [{ value: "overdue", label: "Overdue returns" }] },
            ]}
          />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={UserCheck} title={q || categoryId || overdue ? "No assignments match your filters" : "No assets are assigned right now"} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Asset</TableHead>
                <TableHead>With</TableHead>
                <TableHead className="hidden md:table-cell">Since</TableHead>
                <TableHead className="hidden lg:table-cell">Expected back</TableHead>
                <TableHead className="hidden sm:table-cell">Condition</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((a) => {
                const asset = serializeAsset(a.asset);
                const late = a.expectedReturnDate && dbDateToISO(a.expectedReturnDate) < today;
                return (
                  <TableRow key={a.id}>
                    <TableCell>
                      <Link href={`/assets/${a.assetId}`} className="font-medium hover:underline">
                        {a.asset.name}
                      </Link>
                      <span className="block text-xs text-muted-foreground">
                        {a.asset.assetTag} · {a.asset.category.name}
                      </span>
                    </TableCell>
                    <TableCell>
                      {a.user.name}
                      {a.transferredFrom && <span className="block text-xs text-muted-foreground">from {a.transferredFrom.user.name}</span>}
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
                      {formatDateOnly(dbDateToISO(a.assignedAt))}
                      <span className="block text-xs">by {a.assignedBy.name}</span>
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap lg:table-cell">
                      {a.expectedReturnDate ? (late ? <Badge variant="danger">{formatDateOnly(dbDateToISO(a.expectedReturnDate))}</Badge> : formatDateOnly(dbDateToISO(a.expectedReturnDate))) : <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <ConditionBadge condition={a.asset.condition} />
                    </TableCell>
                    <TableCell className="text-right">
                      <AssetRowActions asset={asset} categories={[]} employees={employees} today={today} perms={{ ...assetPerms(user, a.asset.categoryId), assign: false, edit: false, delete: false }} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        <Pagination page={page} total={total} basePath="/assets/assignments" params={{ q, category: categoryId, due: overdue ? "overdue" : undefined }} />
      </Card>
    </>
  );
}
