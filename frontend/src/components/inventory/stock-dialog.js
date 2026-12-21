"use client";

import { useMemo, useState } from "react";
import { Loader2, PackageMinus, PackagePlus } from "lucide-react";
import { stockInAction, stockOutAction } from "@/actions/inventory";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { unitAllowsDecimal } from "@/lib/constants";
import { fmtQty } from "@/lib/utils";

/**
 * Stock In (mode="in") or Stock Out (mode="out").
 * items: [{ id, name, unit, quantity, categoryName }]
 */
export function StockDialog({ mode = "in", items, defaultItemId, trigger, open: controlledOpen, onOpenChange }) {
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = onOpenChange ?? setInnerOpen;
  const [itemId, setItemId] = useState(defaultItemId ? String(defaultItemId) : "");
  const [qty, setQty] = useState("");
  const isIn = mode === "in";

  const item = useMemo(() => items.find((i) => String(i.id) === itemId), [items, itemId]);
  const q = Number(qty) || 0;
  const after = item ? (isIn ? item.quantity + q : item.quantity - q) : null;

  const { run, pending, fieldErrors, setFieldErrors } = useServerAction(isIn ? stockInAction : stockOutAction, {
    onSuccess: () => {
      setOpen(false);
      setQty("");
      if (!defaultItemId) setItemId("");
    },
  });

  const grouped = useMemo(() => {
    const g = {};
    for (const i of items) (g[i.categoryName] ||= []).push(i);
    return Object.entries(g);
  }, [items]);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o && defaultItemId) setItemId(String(defaultItemId));
        if (!o) setFieldErrors({});
      }}
    >
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isIn ? <PackagePlus className="size-5 text-emerald-600" /> : <PackageMinus className="size-5 text-red-600" />}
            {isIn ? "Stock In" : "Stock Out"}
          </DialogTitle>
          <DialogDescription>
            {isIn ? "Add newly purchased or received stock." : "Deduct stock that was damaged, expired or miscounted. A reason is required."}
          </DialogDescription>
        </DialogHeader>
        <form noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(new FormData(e.currentTarget));
          }}
        >
          <Field label="Item" htmlFor="itemId" error={fieldErrors.itemId} required>
            <NativeSelect id="itemId" name="itemId" value={itemId} onChange={(e) => setItemId(e.target.value)} disabled={!!defaultItemId}>
              <option value="" disabled>
                Select an item
              </option>
              {grouped.map(([cat, list]) => (
                <optgroup key={cat} label={cat}>
                  {list.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} — {fmtQty(i.quantity)} {i.unit}
                    </option>
                  ))}
                </optgroup>
              ))}
            </NativeSelect>
            {defaultItemId && <input type="hidden" name="itemId" value={itemId} />}
          </Field>
          <Field label={`Quantity${item ? ` (${item.unit})` : ""}`} htmlFor="quantity" error={fieldErrors.quantity} required>
            <Input
              id="quantity"
              name="quantity"
              type="number"
              inputMode="decimal"
              min="0"
              max={!isIn && item ? item.quantity : undefined}
              step={item && unitAllowsDecimal(item.unit) ? "0.01" : "1"}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              aria-invalid={!!fieldErrors.quantity}
            />
          </Field>
          <Field label={isIn ? "Note" : "Reason"} htmlFor="note" error={fieldErrors.note} required={!isIn}>
            <Input id="note" name="note" placeholder={isIn ? "Optional, e.g. Invoice #1042" : "e.g. Expired, damaged in storage"} />
          </Field>
          {item && (
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-muted/60 p-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Current stock</p>
                <p className="font-semibold tabular-nums">
                  {fmtQty(item.quantity)} {item.unit}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">After this</p>
                <p className={`font-semibold tabular-nums ${after < 0 ? "text-red-600" : ""}`}>
                  {after < 0 ? "Not enough stock" : `${fmtQty(after)} ${item.unit}`}
                </p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant={isIn ? "success" : "destructive"} disabled={pending || !item || (!isIn && after < 0)}>
              {pending && <Loader2 className="animate-spin" />}
              {isIn ? "Add stock" : "Deduct stock"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
