import Link from "next/link";
import { ArrowLeft, PackageMinus, PackagePlus, TrendingDown } from "lucide-react";
import { can, getCurrentUser } from "@/lib/auth";
import { getView } from "@/lib/api";
import { fmtQty } from "@/lib/utils";
import { formatDate, formatDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { EmptyState } from "@/components/common/empty-state";
import { ActiveBadge, StockBadge, TransactionBadge } from "@/components/common/status-badges";
import { Pagination } from "@/components/common/pagination";
import { ItemRowActions } from "@/components/inventory/item-row-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Item history" };

export default async function InventoryItemPage({ params, searchParams }) {
  const { id } = await params;
  const { item, page, transactions, total, sum, categories } = await getView(`/inventory/${id}`, await searchParams);
  const user = await getCurrentUser();
  const cid = item.categoryId;
  const perms = { stock: can(user, "inventory.manage_stock", { categoryId: cid }), edit: can(user, "inventory.edit", { categoryId: cid }), delete: can(user, "inventory.delete", { categoryId: cid }) };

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
            <Pagination page={page} total={total} basePath={`/inventory/${item.id}`} />
          </>
        )}
      </Card>
    </>
  );
}
