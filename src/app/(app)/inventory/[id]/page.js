import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, PackageMinus, PackagePlus, TrendingDown } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";

const KEYS = ["inventory.view", "inventory.create", "inventory.edit", "inventory.delete", "inventory.manage_stock"];
import { prisma } from "@/lib/prisma";
import { fmtQty } from "@/lib/utils";
import { formatDate, formatDateTime } from "@/lib/dates";
import { getInventoryCategories, serializeItem } from "@/lib/inventory-queries";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { EmptyState } from "@/components/common/empty-state";
import { ActiveBadge, StockBadge, TransactionBadge } from "@/components/common/status-badges";
import { Pagination, PAGE_SIZE, pageFromParams } from "@/components/common/pagination";
import { ItemRowActions } from "@/components/inventory/item-row-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Item history" };

export default async function InventoryItemPage({ params, searchParams }) {
  const user = await requirePermission(...KEYS);
  const { id } = await params;
  const sp = await searchParams;
  const itemId = Number(id);
  if (!Number.isInteger(itemId)) notFound();

  const record = await prisma.inventoryItem.findFirst({ where: { id: itemId, officeId: user.officeId }, include: { category: true } });
  if (!record || !KEYS.some((k) => can(user, k, { categoryId: record.categoryId }))) notFound();
  const item = serializeItem(record);
  const cid = record.categoryId;
  const perms = { stock: can(user, "inventory.manage_stock", { categoryId: cid }), edit: can(user, "inventory.edit", { categoryId: cid }), delete: can(user, "inventory.delete", { categoryId: cid }) };
  const page = pageFromParams(sp);

  const [transactions, total, totals, categories] = await Promise.all([
    prisma.inventoryTransaction.findMany({
      where: { itemId },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.inventoryTransaction.count({ where: { itemId } }),
    prisma.inventoryTransaction.groupBy({ by: ["type"], where: { itemId }, _sum: { quantity: true } }),
    getInventoryCategories(user.officeId),
  ]);
  const sum = Object.fromEntries(totals.map((t) => [t.type, Number(t._sum.quantity || 0)]));

  return (
    <>
      <Button variant="ghost" size="sm" asChild className="mb-3 -ml-2">
        <Link href="/inventory">
          <ArrowLeft /> Inventory
        </Link>
      </Button>
      <PageHeader
        title={item.name}
        description={`${item.categoryName}${item.location ? ` · ${item.location}` : ""} · Added ${formatDate(item.createdAt)}`}
        actions={
          <>
            {!item.isActive && <ActiveBadge active={false} inactiveLabel="Archived" />}
            {(perms.stock || perms.edit || perms.delete) && <ItemRowActions item={item} categories={categories.filter((c) => can(user, "inventory.edit", { categoryId: c.id })).map((c) => ({ id: c.id, name: c.name }))} perms={perms} />}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Available now</p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums">
            {fmtQty(item.quantity)} <span className="text-sm font-normal text-muted-foreground">{item.unit}</span>
          </p>
          <div className="mt-2">
            <StockBadge quantity={item.quantity} minStockLevel={item.minStockLevel} />
          </div>
        </Card>
        <StatCard label="Minimum level" value={`${fmtQty(item.minStockLevel)} ${item.unit}`} icon={TrendingDown} tone="warning" />
        <StatCard label="Total stocked in" value={`${fmtQty(sum.STOCK_IN || 0)}`} icon={PackagePlus} tone="success" />
        <StatCard label="Total used / deducted" value={`${fmtQty((sum.USAGE || 0) + (sum.STOCK_OUT || 0))}`} icon={PackageMinus} tone="danger" />
      </div>

      {item.description && (
        <Card className="mb-6">
          <CardContent className="py-4 text-sm text-muted-foreground">{item.description}</CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-4">
          <CardTitle>Stock transaction history</CardTitle>
        </CardHeader>
        {transactions.length === 0 ? (
          <EmptyState title="No transactions yet" />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date & time</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>By</TableHead>
                  <TableHead className="text-right">Quantity</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead className="hidden md:table-cell">Note</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(t.createdAt)}</TableCell>
                    <TableCell>
                      <TransactionBadge type={t.type} />
                    </TableCell>
                    <TableCell>{t.user.name}</TableCell>
                    <TableCell className={`text-right font-medium tabular-nums ${t.type === "STOCK_IN" ? "text-emerald-700" : "text-red-700"}`}>
                      {t.type === "STOCK_IN" ? "+" : "−"}
                      {fmtQty(t.quantity)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{fmtQty(t.balanceAfter)}</TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">{t.note || "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination page={page} total={total} basePath={`/inventory/${itemId}`} />
          </>
        )}
      </Card>
    </>
  );
}
