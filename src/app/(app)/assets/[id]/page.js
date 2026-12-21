import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";

const ASSET_KEYS = ["assets.view", "assets.create", "assets.edit", "assets.delete", "assets.assign", "assets.unassign", "assets.transfer"];
import { prisma } from "@/lib/prisma";
import { formatDateOnly, formatDateTime, todayISO } from "@/lib/dates";
import { assetInclude, getActiveEmployees, getAssetCategories, serializeAsset, assetPerms } from "@/lib/asset-queries";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { ActiveBadge, AssetStatusBadge, ConditionBadge } from "@/components/common/status-badges";
import { AssetRowActions } from "@/components/assets/asset-row-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Asset details" };

function Detail({ label, children }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium">{children || "—"}</dd>
    </div>
  );
}

export default async function AssetDetailPage({ params }) {
  const user = await requirePermission(...ASSET_KEYS);
  const { id } = await params;
  const assetId = Number(id);
  if (!Number.isInteger(assetId)) notFound();

  const record = await prisma.asset.findFirst({ where: { id: assetId, officeId: user.officeId }, include: assetInclude });
  if (!record) notFound();
  // Category limits: someone allowed only some categories can't open the others by URL.
  if (!ASSET_KEYS.some((k) => can(user, k, { categoryId: record.categoryId }))) notFound();
  const asset = serializeAsset(record);
  const cid = record.categoryId;
  const perms = assetPerms(user, cid);

  const [assignments, events, categories, employees] = await Promise.all([
    prisma.assetAssignment.findMany({
      where: { assetId },
      include: { user: { select: { name: true } }, assignedBy: { select: { name: true } } },
      orderBy: [{ assignedAt: "desc" }, { id: "desc" }],
    }),
    prisma.assetEvent.findMany({ where: { assetId }, include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
    getAssetCategories(user.officeId),
    getActiveEmployees(user.officeId),
  ]);

  return (
    <>
      <Button variant="ghost" size="sm" asChild className="mb-3 -ml-2">
        <Link href="/assets">
          <ArrowLeft /> Assets
        </Link>
      </Button>
      <PageHeader
        title={asset.name}
        description={<span className="font-mono">{asset.assetTag}</span>}
        actions={
          <>
            {!asset.isActive && <ActiveBadge active={false} inactiveLabel="Archived" />}
            {(perms.assign || perms.unassign || perms.transfer || perms.edit || perms.delete) && <AssetRowActions asset={asset} categories={categories.filter((c) => can(user, "assets.edit", { categoryId: c.id }))} employees={employees} today={todayISO()} showHistory={false} perms={perms} />}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
              <Detail label="Category">{asset.categoryName}</Detail>
              <Detail label="Status">
                <AssetStatusBadge status={asset.status} />
              </Detail>
              <Detail label="Condition">
                <ConditionBadge condition={asset.condition} />
              </Detail>
              <Detail label="Brand / Model">{asset.brandModel}</Detail>
              <Detail label="Serial number">{asset.serialNumber}</Detail>
              <Detail label="Purchase date">{asset.purchaseDate ? formatDateOnly(asset.purchaseDate) : null}</Detail>
              <Detail label="Location">{asset.location}</Detail>
              <Detail label="Tracking">{asset.assignable ? "Assignable to employees" : "Fixed — tracked by location"}</Detail>
            </dl>
            {asset.remarks && <p className="mt-4 rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">{asset.remarks}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Currently with</CardTitle>
          </CardHeader>
          <CardContent>
            {asset.currentAssignment ? (
              <div className="grid gap-3">
                <p className="text-lg font-semibold">{asset.currentAssignment.userName}</p>
                <Detail label="Assigned on">{formatDateOnly(asset.currentAssignment.assignedAt)}</Detail>
                <Detail label="Expected return">{asset.currentAssignment.expectedReturnDate ? formatDateOnly(asset.currentAssignment.expectedReturnDate) : "Not set"}</Detail>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{asset.assignable ? "Not assigned to anyone." : `Fixed at ${asset.location || "—"}.`}</p>
            )}
          </CardContent>
        </Card>
      </div>

      {asset.assignable && (
        <Card className="mt-6">
          <CardHeader className="pb-4">
            <CardTitle>Assignment history</CardTitle>
          </CardHeader>
          {assignments.length === 0 ? (
            <EmptyState title="Never assigned" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Assigned</TableHead>
                  <TableHead className="hidden md:table-cell">Expected return</TableHead>
                  <TableHead>Returned</TableHead>
                  <TableHead className="hidden sm:table-cell">Condition out → in</TableHead>
                  <TableHead className="hidden lg:table-cell">Assigned by</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.map((as) => (
                  <TableRow key={as.id}>
                    <TableCell className="font-medium">{as.user.name}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatDateOnly(as.assignedAt)}</TableCell>
                    <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">{as.expectedReturnDate ? formatDateOnly(as.expectedReturnDate) : "—"}</TableCell>
                    <TableCell className="whitespace-nowrap">{as.returnedAt ? formatDateOnly(as.returnedAt) : <span className="font-medium text-sky-700">With employee</span>}</TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <span className="flex items-center gap-1.5">
                        <ConditionBadge condition={as.conditionAtAssignment} /> → <ConditionBadge condition={as.conditionAtReturn} />
                      </span>
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground lg:table-cell">{as.assignedBy.name}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      )}

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Activity & maintenance history</CardTitle>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <p className="text-sm text-muted-foreground">No history yet.</p>
          ) : (
            <ol className="relative grid gap-4 border-l pl-5">
              {events.map((e) => (
                <li key={e.id} className="relative">
                  <span className="absolute -left-[25px] top-1.5 size-2.5 rounded-full border-2 border-background bg-zinc-400" />
                  <p className="text-sm">{e.description}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(e.createdAt)} · {e.user.name}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </>
  );
}
