"use client";

import { useState } from "react";
import { Pencil, Plus, Power } from "lucide-react";
import { createAssetCategoryAction, setAssetCategoryActiveAction, updateAssetCategoryAction } from "@/actions/assets";
import { FormDialog, RowMenu, useToggle } from "@/components/common/form-dialog";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

function Fields({ category, errors }) {
  return (
    <>
      <Field label="Category name" htmlFor="acat-name" error={errors.name} required>
        <Input id="acat-name" name="name" defaultValue={category?.name} placeholder="e.g. Laptop, Keys, Furniture" autoFocus />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Group" htmlFor="acat-group" error={errors.group} required>
          <NativeSelect id="acat-group" name="group" defaultValue={category?.group || "IT"}>
            <option value="IT">IT assets</option>
            <option value="GENERAL">Furniture &amp; general</option>
          </NativeSelect>
        </Field>
        <Field label="Display order" htmlFor="acat-order" error={errors.sortOrder}>
          <Input id="acat-order" name="sortOrder" type="number" min="0" max="999" defaultValue={category?.sortOrder ?? 0} />
        </Field>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="assignable" defaultChecked={category ? category.assignable : true} className="mt-0.5 size-4 accent-primary" />
        <span>
          Can be assigned to a person
          <span className="block text-xs text-muted-foreground">Untick for fixed items such as lights or furniture, tracked by location only.</span>
        </span>
      </label>
    </>
  );
}

export function NewAssetCategoryDialog() {
  const [open, setOpen] = useState(false);
  return (
    <FormDialog open={open} onOpenChange={setOpen} title="Add asset category" action={createAssetCategoryAction} submitLabel="Create category" trigger={<Button><Plus /> Add category</Button>}>
      {(errors) => <Fields errors={errors} />}
    </FormDialog>
  );
}

export function AssetCategoryRowActions({ category }) {
  const [edit, setEdit] = useState(false);
  const t = useToggle(setAssetCategoryActiveAction, category.id);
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
      <FormDialog open={edit} onOpenChange={setEdit} title={`Edit ${category.name}`} action={updateAssetCategoryAction.bind(null, category.id)}>
        {(errors) => <Fields category={category} errors={errors} />}
      </FormDialog>
      <ConfirmDialog open={t.confirm} onOpenChange={t.setConfirm} title={`Deactivate ${category.name}?`} description="It disappears from asset forms. Existing history is kept, and you can activate it again any time." confirmLabel="Deactivate" destructive pending={t.toggle.pending} onConfirm={t.deactivate} />
    </>
  );
}
