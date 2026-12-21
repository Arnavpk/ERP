"use client";

import { useState } from "react";
import { Pencil, Plus, Power } from "lucide-react";
import { createInventoryCategoryAction, setInventoryCategoryActiveAction, updateInventoryCategoryAction } from "@/actions/inventory-requests";
import { FormDialog, RowMenu, useToggle } from "@/components/common/form-dialog";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

function CategoryFields({ category, errors }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
        <Field label="Category name" htmlFor="cat-name" error={errors.name} required>
          <Input id="cat-name" name="name" defaultValue={category?.name} placeholder="e.g. Pantry Items" autoFocus />
        </Field>
        <Field label="Code" htmlFor="cat-code" error={errors.code} hint="Prefix for item codes" required>
          <Input id="cat-code" name="code" defaultValue={category?.code} className="uppercase" placeholder="e.g. PAN" />
        </Field>
      </div>
      <Field label="Description" htmlFor="cat-desc" error={errors.description}>
        <Textarea id="cat-desc" name="description" defaultValue={category?.description || ""} rows={2} placeholder="Optional" />
      </Field>
      <Field label="Display order" htmlFor="cat-order" error={errors.sortOrder} hint="Lower numbers show first">
        <Input id="cat-order" name="sortOrder" type="number" min="0" max="999" defaultValue={category?.sortOrder ?? 0} className="w-28" />
      </Field>
    </>
  );
}

export function NewInventoryCategoryDialog() {
  const [open, setOpen] = useState(false);
  return (
    <FormDialog open={open} onOpenChange={setOpen} title="Add inventory category" action={createInventoryCategoryAction} submitLabel="Create category" trigger={<Button><Plus /> Add category</Button>}>
      {(errors) => <CategoryFields errors={errors} />}
    </FormDialog>
  );
}

export function InventoryCategoryRowActions({ category }) {
  const [edit, setEdit] = useState(false);
  const t = useToggle(setInventoryCategoryActiveAction, category.id);
  return (
    <>
      <RowMenu label={category.name}>
        <DropdownMenuItem onSelect={() => setEdit(true)}>
          <Pencil /> Edit
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {category.isActive ? (
          <DropdownMenuItem variant="destructive" onSelect={() => t.setConfirm(true)}>
            <Power /> Deactivate
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={t.activate}>
            <Power /> Activate
          </DropdownMenuItem>
        )}
      </RowMenu>
      <FormDialog open={edit} onOpenChange={setEdit} title={`Edit ${category.name}`} action={updateInventoryCategoryAction.bind(null, category.id)}>
        {(errors) => <CategoryFields category={category} errors={errors} />}
      </FormDialog>
      <ConfirmDialog
        open={t.confirm}
        onOpenChange={t.setConfirm}
        title={`Deactivate ${category.name}?`}
        description="It disappears from item forms, requests and Excel templates. Its history is kept, and you can activate it again any time."
        confirmLabel="Deactivate"
        destructive
        pending={t.toggle.pending}
        onConfirm={t.deactivate}
      />
    </>
  );
}
