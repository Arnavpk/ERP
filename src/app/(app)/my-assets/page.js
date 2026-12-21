import { Laptop } from "lucide-react";
import { requireOfficeMember } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDateOnly } from "@/lib/dates";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { ConditionBadge } from "@/components/common/status-badges";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "My Assets" };

export default async function MyAssetsPage() {
  const user = await requireOfficeMember();
  // Always scoped to the signed-in user — employees only ever see their own assignments.
  const assignments = await prisma.assetAssignment.findMany({
    where: { userId: user.id },
    include: { asset: { include: { category: true } } },
    orderBy: [{ assignedAt: "desc" }, { id: "desc" }],
  });
  const current = assignments.filter((a) => !a.returnedAt);
  const past = assignments.filter((a) => a.returnedAt);

  return (
    <>
      <PageHeader title="My Assets" description="Company assets currently assigned to you. Contact the admin to return or report a problem." />
      {current.length === 0 ? (
        <Card>
          <EmptyState icon={Laptop} title="No assets assigned to you" description="When the admin assigns a laptop, key or other asset to you, it will show up here." />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {current.map((a) => (
            <Card key={a.id}>
              <CardContent className="grid gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{a.asset.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">{a.asset.assetTag}</p>
                  </div>
                  <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600">{a.asset.category.name}</span>
                </div>
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Brand / Model</dt>
                    <dd>{a.asset.brandModel || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Serial no.</dt>
                    <dd>{a.asset.serialNumber || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Assigned on</dt>
                    <dd>{formatDateOnly(a.assignedAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Return by</dt>
                    <dd>{a.expectedReturnDate ? formatDateOnly(a.expectedReturnDate) : "—"}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-xs text-muted-foreground">Condition when given</dt>
                    <dd className="mt-0.5">
                      <ConditionBadge condition={a.conditionAtAssignment} />
                    </dd>
                  </div>
                </dl>
                {a.notes && <p className="rounded-md bg-muted/60 p-2 text-xs text-muted-foreground">{a.notes}</p>}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {past.length > 0 && (
        <Card className="mt-6">
          <CardHeader className="pb-4">
            <CardTitle>Previously assigned</CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Asset</TableHead>
                <TableHead>Assigned</TableHead>
                <TableHead>Returned</TableHead>
                <TableHead className="hidden sm:table-cell">Condition at return</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {past.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>
                    <p className="font-medium">{a.asset.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">{a.asset.assetTag}</p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{formatDateOnly(a.assignedAt)}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatDateOnly(a.returnedAt)}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <ConditionBadge condition={a.conditionAtReturn} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </>
  );
}
