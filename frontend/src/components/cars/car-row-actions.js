"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, MoreHorizontal, Pencil } from "lucide-react";
import { setCarActiveAction } from "@/actions/cars";
import { useServerAction } from "@/components/common/use-action";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CarFormDialog } from "./car-form-dialog";

export function CarRowActions({ car }) {
  const [dialog, setDialog] = useState(null);
  const toggle = useServerAction(setCarActiveAction, { onSuccess: () => setDialog(null) });
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${car.registrationNumber}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {car.isActive ? (
            <>
              <DropdownMenuItem onSelect={() => setDialog("edit")}>
                <Pencil /> Edit / change status
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setDialog("archive")}>
                <Archive /> Archive car
              </DropdownMenuItem>
            </>
          ) : (
            <DropdownMenuItem onSelect={() => toggle.run(car.id, true)}>
              <ArchiveRestore /> Restore car
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog === "edit" && <CarFormDialog car={car} open onOpenChange={(o) => setDialog(o ? "edit" : null)} />}
      <ConfirmDialog
        open={dialog === "archive"}
        onOpenChange={(o) => setDialog(o ? "archive" : null)}
        title={`Archive ${car.name}?`}
        description="It can no longer be assigned. All trip history is kept. You can restore it later."
        confirmLabel="Archive"
        destructive
        pending={toggle.pending}
        onConfirm={() => toggle.run(car.id, false)}
      />
    </>
  );
}
