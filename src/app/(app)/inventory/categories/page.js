import { Tags } from "lucide-react";
import { requireOfficeAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { ActiveBadge } from "@/components/common/status-badges";
import { InventoryCategoryRowActions, NewInventoryCategoryDialog } from "@/components/inventory/category-dialogs";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Inventory categories" };

export default async function InventoryCategoriesPage() {
  const user = await requireOfficeAdmin();
  const categories = await prisma.inventoryCategory.findMany({
    where: { officeId: user.officeId },
    include: { _count: { select: { items: { where: { isActive: true } }, roleAccess: true } } },
    orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
  });

  return (
    <>
      <PageHeader title="Inventory categories" description="Group items (housekeeping, stationery, pantry…) and limit roles to the categories they handle." actions={<NewInventoryCategoryDialog />} />
      <Card>
        {categories.length === 0 ? (
          <EmptyState icon={Tags} title="No categories yet" description="Add a category before adding items." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Category</TableHead>
                <TableHead>Code</TableHead>
                <TableHead className="text-right">Active items</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Roles limited to it</TableHead>
                <TableHead className="hidden text-right md:table-cell">Order</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <span className="font-medium">{c.name}</span>
                    {c.description && <p className="max-w-xs truncate text-xs text-muted-foreground">{c.description}</p>}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{c.code}</TableCell>
                  <TableCell className="text-right tabular-nums">{c._count.items}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">{c._count.roleAccess}</TableCell>
                  <TableCell className="hidden text-right tabular-nums text-muted-foreground md:table-cell">{c.sortOrder}</TableCell>
                  <TableCell>
                    <ActiveBadge active={c.isActive} />
                  </TableCell>
                  <TableCell className="text-right">
                    <InventoryCategoryRowActions category={{ id: c.id, name: c.name, code: c.code, description: c.description, sortOrder: c.sortOrder, isActive: c.isActive }} />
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
