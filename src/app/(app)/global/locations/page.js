import Link from "next/link";
import { MapPin } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { param } from "@/lib/utils";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { FilterBar } from "@/components/common/filter-bar";
import { ActiveBadge } from "@/components/common/status-badges";
import { Pagination, PAGE_SIZE, pageFromParams } from "@/components/common/pagination";
import { GlobalTabs } from "@/components/organization/global-tabs";
import { LocationRowActions, NewLocationDialog } from "@/components/organization/dialogs";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Locations" };

export default async function LocationsPage({ searchParams }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const q = param(sp, "q").trim();
  const status = param(sp, "status");
  const brandId = Number(param(sp, "brand")) || undefined;
  const page = pageFromParams(sp);
  const where = {
    ...(brandId ? { brandId } : {}),
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { city: { contains: q, mode: "insensitive" } }] } : {}),
    ...(status ? { isActive: status === "active" } : {}),
  };
  const [rows, total, brands] = await Promise.all([
    prisma.location.findMany({
      where,
      orderBy: [{ brand: { name: "asc" } }, { name: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { brand: { select: { name: true, isActive: true } }, offices: { select: { isActive: true } } },
    }),
    prisma.location.count({ where }),
    prisma.brand.findMany({ select: { id: true, name: true, isActive: true }, orderBy: { name: "asc" } }),
  ]);
  const activeBrands = brands.filter((b) => b.isActive);

  return (
    <>
      <PageHeader title="Global settings" description="Locations belong to a brand and hold its offices." actions={<NewLocationDialog brands={activeBrands} defaultBrandId={activeBrands.some((b) => b.id === brandId) ? brandId : undefined} />} />
      <GlobalTabs active="locations" />
      <Card>
        <div className="border-b p-3">
          <FilterBar
            placeholder="Search name or city…"
            filters={[
              { name: "brand", label: "All brands", options: brands.map((b) => ({ value: String(b.id), label: b.name })) },
              { name: "status", label: "All statuses", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
            ]}
          />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={MapPin} title={q || status || brandId ? "No locations match" : "No locations yet"} description={activeBrands.length ? "Add a location under a brand." : "Add an active brand first."} />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Location</TableHead>
                  <TableHead>Brand</TableHead>
                  <TableHead className="hidden md:table-cell">City / State</TableHead>
                  <TableHead>Offices</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="font-medium">{l.name}</TableCell>
                    <TableCell>
                      {l.brand.name}
                      {!l.brand.isActive && <span className="ml-1 text-xs text-amber-700">(brand inactive)</span>}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">{[l.city, l.state, l.country].filter(Boolean).join(", ") || "—"}</TableCell>
                    <TableCell>
                      <Link href={`/global/offices?location=${l.id}`} className="tabular-nums hover:underline">{l.offices.length}</Link>
                    </TableCell>
                    <TableCell><ActiveBadge active={l.isActive} /></TableCell>
                    <TableCell className="text-right">
                      <LocationRowActions location={{ id: l.id, name: l.name, city: l.city, state: l.state, country: l.country, brandId: l.brandId, brandName: l.brand.name, isActive: l.isActive, officeCount: l.offices.length }} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination page={page} total={total} basePath="/global/locations" params={{ q, status, brand: brandId }} />
          </>
        )}
      </Card>
    </>
  );
}
