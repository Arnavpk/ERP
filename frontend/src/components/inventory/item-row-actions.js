"use client";

import { useState } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, History, MoreHorizontal, PackageMinus, PackagePlus, Pencil } from "lucide-react";
import { archiveItemAction, restoreItemAction } from "@/actions/inventory";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { ItemFormDialog } from "./item-form-dialog";
import { StockDialog } from "./stock-dialog";

/** perms: what the signed-in user may do with this item (the server checks again). */
export function ItemRowActions({ item, categories, compact = false, perms = { stock: true, edit: true, delete: true } }) {
  const [dialog, setDialog] = useState(null);
  const archive = useServerAction(archiveItemAction, { onSuccess: () => setDialog(null) });
  const restore = useServerAction(restoreItemAction);
  const stockItem = [{ id: item.id, name: item.name, unit: item.unit, quantity: item.quantity, categoryName: item.categoryName }];

  return (
    <div className="flex items-center justify-end gap-1">
      {item.isActive && !compact && perms.stock && (
        <Button variant="outline" size="sm" onClick={() => setDialog("in")} className="hidden md:inline-flex">
          <PackagePlus /> Stock In
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${item.name}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {item.isActive ? (
            <>
              {perms.stock && (
                <>
                  <DropdownMenuItem onSelect={() => setDialog("in")}>
                    <PackagePlus /> Stock In
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setDialog("out")} disabled={item.quantity <= 0}>
                    <PackageMinus /> Stock Out
                  </DropdownMenuItem>
                </>
              )}
              {perms.edit && (
                <DropdownMenuItem onSelect={() => setDialog("edit")}>
                  <Pencil /> Edit details
                </DropdownMenuItem>
              )}
              <DropdownMenuItem asChild>
                <Link href={`/inventory/${item.id}`}>
                  <History /> View history
                </Link>
              </DropdownMenuItem>
              {perms.delete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => setDialog("archive")}>
                    <Archive /> Archive item
                  </DropdownMenuItem>
                </>
              )}
            </>
          ) : (
            <>
              <DropdownMenuItem asChild>
                <Link href={`/inventory/${item.id}`}>
                  <History /> View history
                </Link>
              </DropdownMenuItem>
              {perms.delete && (
                <DropdownMenuItem onSelect={() => restore.run(item.id)}>
                  <ArchiveRestore /> Restore item
                </DropdownMenuItem>
              )}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <StockDialog mode="in" items={stockItem} defaultItemId={item.id} open={dialog === "in"} onOpenChange={(o) => setDialog(o ? "in" : null)} />
      <StockDialog mode="out" items={stockItem} defaultItemId={item.id} open={dialog === "out"} onOpenChange={(o) => setDialog(o ? "out" : null)} />
      {dialog === "edit" && <ItemFormDialog categories={categories} item={item} open onOpenChange={(o) => setDialog(o ? "edit" : null)} />}
      <ConfirmDialog
        open={dialog === "archive"}
        onOpenChange={(o) => setDialog(o ? "archive" : null)}
        title={`Archive ${item.name}?`}
        description="Employees will no longer see this item. All usage and stock history is kept and still appears in reports. You can restore it later."
        confirmLabel="Archive"
        destructive
        pending={archive.pending}
        onConfirm={() => archive.run(item.id)}
      />
    </div>
  );
}
