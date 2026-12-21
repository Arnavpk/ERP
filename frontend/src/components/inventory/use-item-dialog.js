"use client";

import { useState } from "react";
import { Loader2, Minus, Plus } from "lucide-react";
import { recordUsageAction } from "@/actions/inventory";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { unitAllowsDecimal } from "@/lib/constants";
import { fmtQty } from "@/lib/utils";

export function UseItemDialog({ item }) {
  const [open, setOpen] = useState(false);
  const decimal = unitAllowsDecimal(item.unit);
  const [qty, setQty] = useState("1");
  const q = Number(qty);
  const tooMuch = q > item.quantity;
  const invalid = !qty || Number.isNaN(q) || q <= 0 || (!decimal && !Number.isInteger(q));

  const { run, pending, fieldErrors, setFieldErrors } = useServerAction(recordUsageAction, {
    onSuccess: () => {
      setOpen(false);
      setQty("1");
    },
  });

  const step = decimal ? 0.5 : 1;
  const bump = (d) => setQty((v) => String(Math.max(0, Math.round(((Number(v) || 0) + d) * 100) / 100)));

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setFieldErrors({});
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" className="w-full" disabled={item.quantity <= 0}>
          {item.quantity <= 0 ? "Out of stock" : "Use item"}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Use {item.name}</DialogTitle>
          <DialogDescription>
            Available: <span className="font-medium text-foreground">{fmtQty(item.quantity)} {item.unit}</span>
          </DialogDescription>
        </DialogHeader>
        <form noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(new FormData(e.currentTarget));
          }}
        >
          <input type="hidden" name="itemId" value={item.id} />
          <Field
            label={`Quantity used (${item.unit})`}
            htmlFor="quantity"
            error={fieldErrors.quantity || (tooMuch ? `You can use at most ${fmtQty(item.quantity)} ${item.unit}.` : null)}
          >
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="icon" onClick={() => bump(-step)} aria-label="Decrease">
                <Minus />
              </Button>
              <Input
                id="quantity"
                name="quantity"
                type="number"
                inputMode={decimal ? "decimal" : "numeric"}
                min="0"
                max={item.quantity}
                step={decimal ? "0.01" : "1"}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="h-10 text-center text-lg font-semibold"
                aria-invalid={tooMuch || !!fieldErrors.quantity}
                autoFocus
              />
              <Button type="button" variant="outline" size="icon" onClick={() => bump(step)} aria-label="Increase">
                <Plus />
              </Button>
            </div>
          </Field>
          <Field label="Note" htmlFor="note" hint="Optional — e.g. for client meeting">
            <Input id="note" name="note" maxLength={255} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="success" disabled={pending || tooMuch || invalid}>
              {pending && <Loader2 className="animate-spin" />}
              Submit Usage
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
