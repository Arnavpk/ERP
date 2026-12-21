import Link from "next/link";
import { AlertTriangle, Building } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { param } from "@/lib/utils";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { FilterBar } from "@/components/common/filter-bar";
import { ActiveBadge } from "@/components/common/status-badges";
import { Pagination, PAGE_SIZE, pageFromParams } from "@/components/common/pagination";
import { GlobalTabs } from "@/components/organization/global-tabs";
import { NewOfficeDialog, OfficeRowActions } from "@/components/organization/dialogs";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Offices" };

export default async function OfficesPage({ searchParams }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const q = param(sp, "q").trim();
  const status = param(sp, "status");
  const admin = param(sp, "admin");
  const brandId = Number(param(sp, "brand")) || undefined;
  const locationId = Number(param(sp, "location")) || undefined;
  const page = pageFromParams(sp);
  const where = {
    ...(locationId ? { locationId } : brandId ? { location: { brandId } } : {}),
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { city: { contains: q, mode: "insensitive" } }] } : {}),
    ...(status ? { isActive: status === "active" } : {}),
    ...(admin === "none" ? { adminAssignments: { none: { isActive: true } } } : admin === "assigned" ? { adminAssignments: { some: { isActive: true } } } : {}),
  };
  const [rows, total, brands, locations, unmapped] = await Promise.all([
    prisma.office.findMany({
      where,
      orderBy: [{ location: { brand: { name: "asc" } } }, { location: { name: "asc" } }, { name: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        location: { select: { id: true, name: true, isActive: true, brandId: true, brand: { select: { name: true, isActive: true } } } },
        adminAssignments: { where: { isActive: true }, select: { user: { select: { name: true, email: true } } } },
        _count: { select: { users: { where: { systemRole: "USER", isActive: true } } } },
      },
    }),
    prisma.office.count({ where }),
    prisma.brand.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.location.findMany({ select: { id: true, name: true, isActive: true, brandId: true, brand: { select: { name: true, isActive: true } } }, orderBy: [{ brand: { name: "asc" } }, { name: "asc" }] }),
    prisma.office.count({ where: { locationId: null } }),
  ]);
  const activeLocations = locations.filter((l) => l.isActive && l.brand.isActive).map((l) => ({ id: l.id, name: l.name, brandId: l.brandId, brandName: l.brand.name }));
  const locationOptions = locations.filter((l) => !brandId || l.brandId === brandId).map((l) => ({ value: String(l.id), label: `${l.brand.name} · ${l.name}` }));

  return (
    <>
      <PageHeader title="Global settings" description="Each office is fully separate and has exactly one Admin." actions={<NewOfficeDialog locations={activeLocations} defaultLocationId={activeLocations.some((l) => l.id === locationId) ? locationId : undefined} />} />
      <GlobalTabs active="offices" />
      {unmapped > 0 && (
        <Alert variant="warning" className="mb-4">
          <AlertTriangle />
          <span>
            {unmapped} older office{unmapped === 1 ? " is" : "s are"} not under a brand and location. Run <code className="rounded bg-muted px-1 text-xs">npm run db:backfill-legacy -- --brand &quot;Name&quot;</code> on the server, then move them as needed.
          </span>
        </Alert>
      )}
      <Card>
        <div className="border-b p-3">
          <FilterBar
            placeholder="Search office or city…"
            filters={[
              { name: "brand", label: "All brands", options: brands.map((b) => ({ value: String(b.id), label: b.name })) },
              { name: "location", label: "All locations", options: locationOptions },
              { name: "admin", label: "Any Admin status", options: [{ value: "none", label: "No Admin" }, { value: "assigned", label: "Has an Admin" }] },
              { name: "status", label: "All statuses", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
            ]}
          />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={Building} title="No offices match" description={activeLocations.length ? "Add an office under a location." : "Add an active location first."} />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Office</TableHead>
                  <TableHead>Brand · Location</TableHead>
                  <TableHead>Admin</TableHead>
                  <TableHead className="hidden sm:table-cell">People</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((o) => {
                  const adminUser = o.adminAssignments[0]?.user;
                  const parentInactive = o.location && (!o.location.isActive || !o.location.brand.isActive);
                  return (
                    <TableRow key={o.id}>
                      <TableCell>
                        <p className="font-medium">{o.name}</p>
                        {(o.city || o.address) && <p className="text-xs text-muted-foreground">{[o.address, o.city].filter(Boolean).join(", ")}</p>}
                      </TableCell>
                      <TableCell className="text-sm">
                        {o.location ? `${o.location.brand.name} · ${o.location.name}` : <span className="text-amber-700">Not mapped yet</span>}
                        {parentInactive && <p className="text-xs text-amber-700">{o.location.brand.isActive ? "Location" : "Brand"} inactive</p>}
                      </TableCell>
                      <TableCell className="text-sm">
                        {adminUser ? (
                          <>
                            {adminUser.name} <span className="block text-xs text-muted-foreground">{adminUser.email}</span>
                          </>
                        ) : o.isActive && !parentInactive && o.location ? (
                          <Link href={`/global/admin-assignments?office=${o.id}`} className="font-medium text-amber-700 hover:underline">Assign Admin</Link>
                        ) : (
                          <span className="text-muted-foreground">No Admin</span>
                        )}
                      </TableCell>
                      <TableCell className="hidden tabular-nums sm:table-cell">{o._count.users}</TableCell>
                      <TableCell><ActiveBadge active={o.isActive} /></TableCell>
                      <TableCell className="text-right">
                        <OfficeRowActions
                          office={{ id: o.id, name: o.name, city: o.city, address: o.address, locationId: o.locationId, locationName: o.location?.name, brandId: o.location?.brandId, brandName: o.location?.brand.name, isActive: o.isActive, hasAdmin: !!adminUser }}
                          locations={activeLocations.filter((l) => !o.location || l.brandId === o.location.brandId)}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <Pagination page={page} total={total} basePath="/global/offices" params={{ q, status, admin, brand: brandId, location: locationId }} />
          </>
        )}
      </Card>
    </>
  );
}
