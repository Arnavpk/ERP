import Link from "next/link";
import { Tags } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { param } from "@/lib/utils";
import { formatDate } from "@/lib/dates";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { FilterBar } from "@/components/common/filter-bar";
import { ActiveBadge } from "@/components/common/status-badges";
import { Pagination, PAGE_SIZE, pageFromParams } from "@/components/common/pagination";
import { GlobalTabs } from "@/components/organization/global-tabs";
import { BrandRowActions, NewBrandDialog } from "@/components/organization/dialogs";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Brands" };

export default async function BrandsPage({ searchParams }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const q = param(sp, "q").trim();
  const status = param(sp, "status");
  const page = pageFromParams(sp);
  const where = {
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { code: { contains: q, mode: "insensitive" } }] } : {}),
    ...(status ? { isActive: status === "active" } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.brand.findMany({
      where,
      orderBy: { name: "asc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { locations: { select: { isActive: true, _count: { select: { offices: true } } } } },
    }),
    prisma.brand.count({ where }),
  ]);

  return (
    <>
      <PageHeader title="Global settings" description="Brands, their locations and offices. Add new ones any time; nothing is hardcoded." actions={<NewBrandDialog />} />
      <GlobalTabs active="brands" />
      <Card>
        <div className="border-b p-3">
          <FilterBar placeholder="Search name or code…" filters={[{ name: "status", label: "All statuses", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] }]} />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={Tags} title={q || status ? "No brands match" : "No brands yet"} description={q || status ? "Try clearing the filters." : "Add your first brand to start building locations and offices."} />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Brand</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Locations</TableHead>
                  <TableHead>Offices</TableHead>
                  <TableHead className="hidden md:table-cell">Created</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((b) => {
                  const officeCount = b.locations.reduce((n, l) => n + l._count.offices, 0);
                  return (
                    <TableRow key={b.id}>
                      <TableCell>
                        <p className="font-medium">{b.name}</p>
                        {b.description && <p className="max-w-sm truncate text-xs text-muted-foreground">{b.description}</p>}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{b.code}</TableCell>
                      <TableCell>
                        <Link href={`/global/locations?brand=${b.id}`} className="tabular-nums hover:underline">{b.locations.length}</Link>
                      </TableCell>
                      <TableCell>
                        <Link href={`/global/offices?brand=${b.id}`} className="tabular-nums hover:underline">{officeCount}</Link>
                      </TableCell>
                      <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">{formatDate(b.createdAt)}</TableCell>
                      <TableCell><ActiveBadge active={b.isActive} /></TableCell>
                      <TableCell className="text-right">
                        <BrandRowActions brand={{ id: b.id, name: b.name, code: b.code, description: b.description, isActive: b.isActive, officeCount }} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <Pagination page={page} total={total} basePath="/global/brands" params={{ q, status }} />
          </>
        )}
      </Card>
    </>
  );
}
