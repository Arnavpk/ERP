import Link from "next/link";
import { History, Package, PackagePlus, Plus } from "lucide-react";
import { can, canAny, categoryScope, requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { param, fmtQty, cn } from "@/lib/utils";
import { formatDate, formatDateTime } from "@/lib/dates";
import { getInventoryCategories, serializeItem, stockWhere } from "@/lib/inventory-queries";
import { PageHeader } from "@/components/common/page-header";
import { TabLinks } from "@/components/common/tab-links";
import { FilterBar } from "@/components/common/filter-bar";
import { EmptyState } from "@/components/common/empty-state";
import { StockBadge } from "@/components/common/status-badges";
import { Pagination, PAGE_SIZE, pageFromParams } from "@/components/common/pagination";
import { ItemFormDialog } from "@/components/inventory/item-form-dialog";
import { StockDialog } from "@/components/inventory/stock-dialog";
import { ItemRowActions } from "@/components/inventory/item-row-actions";
import { UseItemDialog } from "@/components/inventory/use-item-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Inventory" };

function searchWhere(q) {
  if (!q) return {};
  return { OR: [{ name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }, { location: { contains: q, mode: "insensitive" } }] };
}

const MANAGE_KEYS = ["inventory.create", "inventory.edit", "inventory.delete", "inventory.manage_stock"];

export default async function InventoryPage({ searchParams }) {
  const user = await requirePermission("inventory.view", "inventory.request", ...MANAGE_KEYS);
  const sp = await searchParams;
  return canAny(user, MANAGE_KEYS) ? <AdminInventory user={user} sp={sp} /> : <EmployeeInventory user={user} sp={sp} />;
}

// ─────────────────────────── Office admin ───────────────────────────

async function AdminInventory({ user, sp }) {
  const category = param(sp, "category");
  const q = param(sp, "q").trim();
  const stock = param(sp, "stock");
  const archived = category === "archived";

  const scope = categoryScope(user, ["inventory.view", ...MANAGE_KEYS]);
  const categories = (await getInventoryCategories(user.officeId)).filter((c) => !scope.categoryId || scope.categoryId.in.includes(c.id));
  const officeId = user.officeId;
  const perms = { stock: can(user, "inventory.manage_stock"), edit: can(user, "inventory.edit"), delete: can(user, "inventory.delete") };
  const createCats = categories.filter((c) => can(user, "inventory.create", { categoryId: c.id }));
  const where = {
    officeId,
    ...scope,
    isActive: !archived,
    ...(category && !archived ? { category: { code: category } } : {}),
    ...searchWhere(q),
    ...stockWhere(stock),
  };

  const [items, counts, archivedCount, allActive] = await Promise.all([
    prisma.inventoryItem.findMany({ where, include: { category: true }, orderBy: [{ category: { sortOrder: "asc" } }, { name: "asc" }] }),
    prisma.inventoryItem.groupBy({ by: ["categoryId"], where: { officeId, ...scope, isActive: true }, _count: true }),
    prisma.inventoryItem.count({ where: { officeId, ...scope, isActive: false } }),
    prisma.inventoryItem.findMany({ where: { officeId, ...categoryScope(user, ["inventory.manage_stock"]), isActive: true }, include: { category: true }, orderBy: { name: "asc" } }),
  ]);

  const countBy = Object.fromEntries(counts.map((c) => [c.categoryId, c._count]));
  const total = counts.reduce((s, c) => s + c._count, 0);
  const rows = items.map(serializeItem);
  const stockItems = allActive.map(serializeItem);
  const catOptions = categories.map((c) => ({ id: c.id, name: c.name }));
  const qs = (extra) => {
    const p = new URLSearchParams({ ...(q ? { q } : {}), ...(stock ? { stock } : {}), ...extra });
    const s = p.toString();
    return `/inventory${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Inventory"
        description="Housekeeping, stationery and pantry stock in one place."
        actions={
          <>
            {perms.stock && <StockDialog
              mode="in"
              items={stockItems}
              trigger={
                <Button variant="outline">
                  <PackagePlus /> Add Stock
                </Button>
              }
            />}
            {createCats.length > 0 && <ItemFormDialog
              categories={createCats.map((c) => ({ id: c.id, name: c.name }))}
              defaultCategoryId={categories.find((c) => c.code === category)?.id}
              trigger={
                <Button>
                  <Plus /> Add Item
                </Button>
              }
            />}
          </>
        }
      />

      <TabLinks
        active={category}
        tabs={[
          { value: "", label: "All items", href: qs({}), count: total },
          ...categories.map((c) => ({ value: c.code, label: c.name, href: qs({ category: c.code }), count: countBy[c.id] || 0 })),
          { value: "archived", label: "Archived", href: qs({ category: "archived" }), count: archivedCount },
        ]}
      />

      <Card>
        <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center sm:justify-between">
          <FilterBar
            placeholder="Search items…"
            filters={[
              {
                name: "stock",
                label: "All stock levels",
                options: [
                  { value: "attention", label: "Low + Out of stock" },
                  { value: "low", label: "Low stock" },
                  { value: "out", label: "Out of stock" },
                ],
              },
            ]}
          />
          <Button variant="ghost" size="sm" asChild>
            <Link href="/reports?type=stock-transactions">
              <History /> Stock history
            </Link>
          </Button>
        </div>
        {rows.length === 0 ? (
          <EmptyState
            icon={Package}
            title={archived ? "No archived items" : q || stock ? "No items match your filters" : "No inventory items yet"}
            description={!archived && !q && !stock ? "Add your first item to start tracking stock." : undefined}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead className="hidden md:table-cell">Category</TableHead>
                <TableHead className="text-right">Available</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Min. level</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Location</TableHead>
                <TableHead className="hidden xl:table-cell">Date added</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <Link href={`/inventory/${item.id}`} className="font-medium hover:underline">
                      {item.name}
                    </Link>
                    {item.description && <p className="max-w-xs truncate text-xs text-muted-foreground">{item.description}</p>}
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">{item.categoryName}</TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    <span className="font-semibold">{fmtQty(item.quantity)}</span> <span className="text-muted-foreground">{item.unit}</span>
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums text-muted-foreground sm:table-cell">{fmtQty(item.minStockLevel)}</TableCell>
                  <TableCell>
                    <StockBadge quantity={item.quantity} minStockLevel={item.minStockLevel} />
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">{item.location || "—"}</TableCell>
                  <TableCell className="hidden whitespace-nowrap text-muted-foreground xl:table-cell">{formatDate(item.createdAt)}</TableCell>
                  <TableCell className="text-right">
                    <ItemRowActions item={item} categories={catOptions.filter((c) => can(user, "inventory.edit", { categoryId: c.id }))} perms={{ stock: can(user, "inventory.manage_stock", { categoryId: item.categoryId }), edit: can(user, "inventory.edit", { categoryId: item.categoryId }), delete: can(user, "inventory.delete", { categoryId: item.categoryId }) }} />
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

// ─────────────────────────── Employee ───────────────────────────

async function EmployeeInventory({ user, sp }) {
  const tab = param(sp, "tab") === "history" ? "history" : "use";
  const scope = categoryScope(user, ["inventory.request", "inventory.view"]);
  const categories = (await getInventoryCategories(user.officeId)).filter((c) => !scope.categoryId || scope.categoryId.in.includes(c.id));

  return (
    <>
      <PageHeader title="Inventory" description="Pick an item, enter how much you used, and submit. Stock updates automatically." />
      <TabLinks
        active={tab}
        tabs={[
          { value: "use", label: "Use Inventory", href: "/inventory" },
          { value: "history", label: "My Usage History", href: "/inventory?tab=history" },
        ]}
      />
      {tab === "use" ? <UseInventory user={user} sp={sp} categories={categories} /> : <MyUsageHistory user={user} sp={sp} />}
    </>
  );
}

async function UseInventory({ user, sp, categories }) {
  const category = param(sp, "category") || categories[0]?.code || "";
  const q = param(sp, "q").trim();
  const items = (
    await prisma.inventoryItem.findMany({
      where: { officeId: user.officeId, isActive: true, categoryId: { in: categories.map((c) => c.id) }, ...(q ? {} : { category: { code: category } }), ...searchWhere(q) },
      include: { category: true },
      orderBy: { name: "asc" },
    })
  ).map(serializeItem);

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-3 gap-1 rounded-lg border bg-muted/50 p-1 sm:inline-grid sm:w-auto">
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/inventory?category=${c.code}`}
              scroll={false}
              className={cn(
                "rounded-md px-3 py-2 text-center text-sm font-medium text-muted-foreground hover:text-foreground",
                !q && category === c.code && "bg-background text-foreground shadow-xs ring-1 ring-border"
              )}
            >
              {c.code === "HK" ? "HK Items" : c.name}
            </Link>
          ))}
        </div>
        <FilterBar placeholder="Search all items…" />
      </div>

      {q && <p className="text-sm text-muted-foreground">Showing results for “{q}” in all categories.</p>}

      {items.length === 0 ? (
        <Card>
          <EmptyState icon={Package} title="No items found" description="Try another category or search term." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => (
            <Card key={item.id} className="gap-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{item.name}</p>
                  <p className="text-xs text-muted-foreground">{item.categoryName}</p>
                </div>
                <StockBadge quantity={item.quantity} minStockLevel={item.minStockLevel} />
              </div>
              {item.description && <p className="line-clamp-2 text-xs text-muted-foreground">{item.description}</p>}
              <div className="mt-auto flex items-end justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Available</p>
                  <p className="text-xl font-semibold tabular-nums">
                    {fmtQty(item.quantity)} <span className="text-sm font-normal text-muted-foreground">{item.unit}</span>
                  </p>
                </div>
              </div>
              {can(user, "inventory.request", { categoryId: item.categoryId }) && <UseItemDialog item={item} />}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

async function MyUsageHistory({ user, sp }) {
  const page = pageFromParams(sp);
  const where = { userId: user.id, type: "USAGE" };
  const [rows, total] = await Promise.all([
    prisma.inventoryTransaction.findMany({
      where,
      include: { item: { include: { category: true } } },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.inventoryTransaction.count({ where }),
  ]);

  return (
    <Card>
      {rows.length === 0 ? (
        <EmptyState icon={History} title="No usage recorded yet" description="Items you use will appear here." />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date & time</TableHead>
                <TableHead>Item</TableHead>
                <TableHead className="hidden sm:table-cell">Category</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                <TableHead className="hidden md:table-cell">Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(r.createdAt)}</TableCell>
                  <TableCell className="font-medium">{r.item.name}</TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{r.item.category.name}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {fmtQty(r.quantity)} {r.item.unit}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">{r.note || "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination page={page} total={total} basePath="/inventory" params={{ tab: "history" }} />
        </>
      )}
    </Card>
  );
}
