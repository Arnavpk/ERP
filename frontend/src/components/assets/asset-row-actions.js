"use client";

import { useState } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, ArrowLeftRight, History, MoreHorizontal, Pencil, Undo2, UserPlus } from "lucide-react";
import { archiveAssetAction, restoreAssetAction } from "@/actions/assets";
import { useServerAction } from "@/components/common/use-action";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AssetFormDialog } from "./asset-form-dialog";
import { AssignDialog } from "./assign-dialog";
import { ReturnDialog } from "./return-dialog";
import { TransferDialog } from "./transfer-dialog";

/** asset: serialized asset incl. { assignable, currentAssignment } */
/** perms: what the signed-in user may do with this asset's category (the server checks again). */
export function AssetRowActions({ asset, categories, employees, today, showHistory = true, perms = { assign: true, unassign: true, transfer: false, edit: true, delete: true } }) {
  const [dialog, setDialog] = useState(null);
  const archive = useServerAction(archiveAssetAction, { onSuccess: () => setDialog(null) });
  const restore = useServerAction(restoreAssetAction);
  const canAssign = perms.assign && asset.isActive && asset.assignable && asset.status === "AVAILABLE";
  const canReturn = perms.unassign && asset.isActive && !!asset.currentAssignment;
  const canTransfer = perms.transfer && asset.isActive && !!asset.currentAssignment;
  const set = (name) => (o) => setDialog(o ? name : null);

  return (
    <div className="flex items-center justify-end gap-1">
      {canAssign && (
        <Button variant="outline" size="sm" onClick={() => setDialog("assign")} className="hidden md:inline-flex">
          <UserPlus /> Assign
        </Button>
      )}
      {canReturn && (
        <Button variant="outline" size="sm" onClick={() => setDialog("return")} className="hidden md:inline-flex">
          <Undo2 /> Return
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${asset.assetTag}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {asset.isActive ? (
            <>
              {canAssign && (
                <DropdownMenuItem onSelect={() => setDialog("assign")}>
                  <UserPlus /> Assign to employee
                </DropdownMenuItem>
              )}
              {canReturn && (
                <DropdownMenuItem onSelect={() => setDialog("return")}>
                  <Undo2 /> Mark as returned
                </DropdownMenuItem>
              )}
              {canTransfer && (
                <DropdownMenuItem onSelect={() => setDialog("transfer")}>
                  <ArrowLeftRight /> Transfer to another employee
                </DropdownMenuItem>
              )}
              {perms.edit && (
                <DropdownMenuItem onSelect={() => setDialog("edit")}>
                  <Pencil /> Edit / update condition
                </DropdownMenuItem>
              )}
              {showHistory && (
                <DropdownMenuItem asChild>
                  <Link href={`/assets/${asset.id}`}>
                    <History /> View history
                  </Link>
                </DropdownMenuItem>
              )}
              {perms.delete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" disabled={asset.status === "ASSIGNED"} onSelect={() => setDialog("archive")}>
                    <Archive /> Archive asset
                  </DropdownMenuItem>
                </>
              )}
            </>
          ) : (
            <>
              {showHistory && (
                <DropdownMenuItem asChild>
                  <Link href={`/assets/${asset.id}`}>
                    <History /> View history
                  </Link>
                </DropdownMenuItem>
              )}
              {perms.delete && (
                <DropdownMenuItem onSelect={() => restore.run(asset.id)}>
                  <ArchiveRestore /> Restore asset
                </DropdownMenuItem>
              )}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {dialog === "edit" && <AssetFormDialog categories={categories} asset={asset} open onOpenChange={set("edit")} />}
      {dialog === "assign" && <AssignDialog asset={asset} employees={employees} today={today} open onOpenChange={set("assign")} />}
      {dialog === "return" && asset.currentAssignment && (
        <ReturnDialog asset={asset} assignment={asset.currentAssignment} today={today} open onOpenChange={set("return")} />
      )}
      {dialog === "transfer" && asset.currentAssignment && (
        <TransferDialog asset={asset} assignment={asset.currentAssignment} employees={employees} today={today} open onOpenChange={set("transfer")} />
      )}
      <ConfirmDialog
        open={dialog === "archive"}
        onOpenChange={set("archive")}
        title={`Archive ${asset.assetTag}?`}
        description="The asset is removed from the active register. Its assignment and maintenance history is kept. You can restore it later."
        confirmLabel="Archive"
        destructive
        pending={archive.pending}
        onConfirm={() => archive.run(asset.id)}
      />
    </div>
  );
}
