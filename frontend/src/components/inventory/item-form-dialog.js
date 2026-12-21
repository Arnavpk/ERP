"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { createItemAction, updateItemAction } from "@/actions/inventory";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { UNITS, unitAllowsDecimal } from "@/lib/constants";

/** Add or edit an inventory item. `item` present = edit mode (quantity is changed via stock operations only). */
export function ItemFormDialog({ categories, item, defaultCategoryId, trigger, open: controlledOpen, onOpenChange }) {
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = onOpenChange ?? setInnerOpen;
  const [unit, setUnit] = useState(item?.unit || "Pieces");
  const editing = !!item;

  const { run, pending, fieldErrors, setFieldErrors } = useServerAction(
    editing ? updateItemAction.bind(null, item.id) : createItemAction,
    { onSuccess: () => setOpen(false) }
  );

  const step = unitAllowsDecimal(unit) ? "0.01" : "1";

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setFieldErrors({});
      }}
    >
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit item" : "Add inventory item"}</DialogTitle>
          <DialogDescription>
            {editing ? "Update item details. To change the quantity, use Stock In or Stock Out." : "Add a consumable item to office inventory."}
          </DialogDescription>
        </DialogHeader>
        <form noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(new FormData(e.currentTarget));
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Item name" htmlFor="name" error={fieldErrors.name} required>
              <Input id="name" name="name" defaultValue={item?.name} placeholder="e.g. Floor Cleaner" aria-invalid={!!fieldErrors.name} autoFocus />
            </Field>
            <Field label="Item code" htmlFor="itemCode" error={fieldErrors.itemCode} hint="Leave empty to generate one. Used to match Excel rows.">
              <Input id="itemCode" name="itemCode" defaultValue={item?.itemCode || ""} placeholder="Auto" className="uppercase" />
            </Field>
            <Field label="Category" htmlFor="categoryId" error={fieldErrors.categoryId} required>
              <NativeSelect id="categoryId" name="categoryId" defaultValue={item?.categoryId || defaultCategoryId || ""}>
                <option value="" disabled>
                  Select category
                </option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Unit" htmlFor="unit" error={fieldErrors.unit} required>
              <NativeSelect id="unit" name="unit" value={unit} onChange={(e) => setUnit(e.target.value)}>
                {UNITS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.value}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            {!editing && (
              <Field label="Available quantity" htmlFor="quantity" error={fieldErrors.quantity} hint="Opening stock — recorded as a Stock In." required>
                <Input id="quantity" name="quantity" type="number" inputMode="decimal" min="0" step={step} defaultValue="0" aria-invalid={!!fieldErrors.quantity} />
              </Field>
            )}
            <Field label="Minimum stock level" htmlFor="minStockLevel" error={fieldErrors.minStockLevel} hint="Low Stock warning at or below this." required>
              <Input id="minStockLevel" name="minStockLevel" type="number" inputMode="decimal" min="0" step={step} defaultValue={item?.minStockLevel ?? "0"} aria-invalid={!!fieldErrors.minStockLevel} />
            </Field>
            <Field label="Storage location" htmlFor="location" error={fieldErrors.location} className={editing ? "" : "sm:col-span-2"}>
              <Input id="location" name="location" defaultValue={item?.location || ""} placeholder="Optional, e.g. Pantry shelf" />
            </Field>
            <Field label="Description" htmlFor="description" error={fieldErrors.description} className="sm:col-span-2">
              <Textarea id="description" name="description" defaultValue={item?.description || ""} placeholder="Optional" rows={2} />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {editing ? "Save changes" : "Add item"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
