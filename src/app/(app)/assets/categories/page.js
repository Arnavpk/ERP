import { Tags } from "lucide-react";
import { requireOfficeAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ASSET_GROUP_LABEL } from "@/lib/constants";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { ActiveBadge } from "@/components/common/status-badges";
import { AssetCategoryRowActions, NewAssetCategoryDialog } from "@/components/assets/category-dialogs";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Asset categories" };

export default async function AssetCategoriesPage() {
  const user = await requireOfficeAdmin();
  const categories = await prisma.assetCategory.findMany({
    where: { officeId: user.officeId },
    include: { _count: { select: { assets: { where: { isActive: true } }, roleAccess: true } } },
    orderBy: [{ isActive: "desc" }, { group: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
  });
  return (
    <>
      <PageHeader title="Asset categories" description="Laptops, monitors, keys, furniture… Limit roles such as IT Support to the categories they look after." actions={<NewAssetCategoryDialog />} />
      <Card>
        {categories.length === 0 ? (
          <EmptyState icon={Tags} title="No asset categories yet" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Category</TableHead>
                <TableHead>Group</TableHead>
                <TableHead>Tracking</TableHead>
                <TableHead className="text-right">Active assets</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Roles limited to it</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell className="text-muted-foreground">{ASSET_GROUP_LABEL[c.group]}</TableCell>
                  <TableCell className="text-muted-foreground">{c.assignable ? "Assigned to people" : "By location"}</TableCell>
                  <TableCell className="text-right tabular-nums">{c._count.assets}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">{c._count.roleAccess}</TableCell>
                  <TableCell>
                    <ActiveBadge active={c.isActive} />
                  </TableCell>
                  <TableCell className="text-right">
                    <AssetCategoryRowActions category={{ id: c.id, name: c.name, group: c.group, assignable: c.assignable, sortOrder: c.sortOrder, isActive: c.isActive }} />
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
