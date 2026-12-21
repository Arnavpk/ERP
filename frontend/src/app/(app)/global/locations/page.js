import Link from "next/link";
import { MapPin } from "lucide-react";
import { getView } from "@/lib/api";
import { param } from "@/lib/utils";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { FilterBar } from "@/components/common/filter-bar";
import { ActiveBadge } from "@/components/common/status-badges";
import { Pagination, pageFromParams } from "@/components/common/pagination";
import { GlobalTabs } from "@/components/organization/global-tabs";
import { LocationRowActions, NewLocationDialog } from "@/components/organization/dialogs";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Locations" };

export default async function LocationsPage({ searchParams }) {
  const sp = await searchParams;
  const q = param(sp, "q").trim();
  const status = param(sp, "status");
  const brandId = Number(param(sp, "brand")) || undefined;
  const page = pageFromParams(sp);
  const { rows, total, brands } = await getView("/global/locations", sp);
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
