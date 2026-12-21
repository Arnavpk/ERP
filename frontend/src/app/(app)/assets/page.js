import Link from "next/link";
import { Laptop, MapPin, Plus } from "lucide-react";
import { can, getCurrentUser } from "@/lib/auth";


/** What the user may do with assets of one category (the server checks again on every action). */
import { getView } from "@/lib/api";
import { param } from "@/lib/utils";
import { formatDateOnly, todayISO } from "@/lib/dates";
import { ASSET_GROUP_LABEL, ASSET_STATUS_LABEL, ASSET_STATUSES } from "@/lib/constants";
import { assetPerms } from "@/lib/assets";
import { PageHeader } from "@/components/common/page-header";
import { TabLinks } from "@/components/common/tab-links";
import { FilterBar } from "@/components/common/filter-bar";
import { EmptyState } from "@/components/common/empty-state";
import { AssetStatusBadge, ConditionBadge } from "@/components/common/status-badges";
import { AssetFormDialog } from "@/components/assets/asset-form-dialog";
import { AssetRowActions } from "@/components/assets/asset-row-actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Assets" };

export default async function AssetsPage({ searchParams }) {
  const sp = await searchParams;
  const { rows, categories, employees, groupCounts, archivedCount } = await getView("/assets", sp);
  const user = await getCurrentUser();
  const group = param(sp, "group");
  const q = param(sp, "q").trim();
  const status = param(sp, "status");
  const categoryId = Number(param(sp, "category")) || undefined;
  const archived = group === "archived";
  const countGroup = (g) => groupCounts.filter((a) => a.category.group === g).length;
  const today = todayISO();
  const href = (g) => {
    const p = new URLSearchParams({ ...(g ? { group: g } : {}), ...(q ? { q } : {}), ...(status ? { status } : {}) });
    return `/assets${p.toString() ? `?${p}` : ""}`;
  };
  const visibleCats = categories.filter((c) => !group || archived || c.group === group);

  return (
    <>
      <PageHeader
        title="Assets"
        description="Furniture, keys, lights and IT equipment — who has what and where it is."
        actions={
          categories.some((c) => can(user, "assets.create", { categoryId: c.id })) && <AssetFormDialog
            categories={categories.filter((c) => can(user, "assets.create", { categoryId: c.id }))}
            trigger={
              <Button>
                <Plus /> Add Asset
              </Button>
            }
          />
        }
      />
      <TabLinks
        active={group}
        tabs={[
          { value: "", label: "All assets", href: href(""), count: groupCounts.length },
          { value: "GENERAL", label: ASSET_GROUP_LABEL.GENERAL, href: href("GENERAL"), count: countGroup("GENERAL") },
          { value: "IT", label: ASSET_GROUP_LABEL.IT, href: href("IT"), count: countGroup("IT") },
          { value: "archived", label: "Archived", href: href("archived"), count: archivedCount },
        ]}
      />
      <Card>
        <div className="border-b p-3">
          <FilterBar
            placeholder="Search name, ID, serial, employee…"
            filters={[
              { name: "category", label: "All categories", options: visibleCats.map((c) => ({ value: String(c.id), label: c.name })) },
              { name: "status", label: "All statuses", options: ASSET_STATUSES.map((s) => ({ value: s, label: ASSET_STATUS_LABEL[s] })) },
            ]}
          />
        </div>
        {rows.length === 0 ? (
          <EmptyState
            icon={Laptop}
            title={archived ? "No archived assets" : q || status || categoryId ? "No assets match your filters" : "No assets registered yet"}
            description={!archived && !q && !status ? "Register your first asset to start tracking it." : undefined}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Asset</TableHead>
                <TableHead className="hidden md:table-cell">Category</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden sm:table-cell">Condition</TableHead>
                <TableHead className="hidden lg:table-cell">Assigned to / Location</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>
                    <Link href={`/assets/${a.id}`} className="font-medium hover:underline">
                      {a.name}
                    </Link>
                    <p className="font-mono text-xs text-muted-foreground">
                      {a.assetTag}
                      {a.brandModel ? <span className="font-sans"> · {a.brandModel}</span> : null}
                    </p>
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">{a.categoryName}</TableCell>
                  <TableCell>
                    <AssetStatusBadge status={a.status} />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <ConditionBadge condition={a.condition} />
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    {a.currentAssignment ? (
                      <div>
                        <p className="font-medium">{a.currentAssignment.userName}</p>
                        <p className="text-xs text-muted-foreground">since {formatDateOnly(a.currentAssignment.assignedAt)}</p>
                      </div>
                    ) : (
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        <MapPin className="size-3.5" />
                        {a.location || "—"}
                        {!a.assignable && <span className="rounded bg-zinc-100 px-1.5 text-[11px] text-zinc-600">fixed</span>}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <AssetRowActions asset={a} categories={categories.filter((c) => can(user, "assets.edit", { categoryId: c.id }))} employees={employees} today={today} perms={assetPerms(user, a.categoryId)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
