"use client";

import { Loader2, UserPlus } from "lucide-react";
import { assignAssetAction } from "@/actions/assets";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ASSET_CONDITION_LABEL, ASSET_CONDITIONS } from "@/lib/constants";

export function AssignDialog({ asset, employees, today, open, onOpenChange }) {
  const { run, pending, fieldErrors, setFieldErrors } = useServerAction(assignAssetAction, { onSuccess: () => onOpenChange(false) });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setFieldErrors({});
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="size-5 text-sky-600" /> Assign {asset.name}
          </DialogTitle>
          <DialogDescription>
            {asset.assetTag}
            {asset.brandModel ? ` · ${asset.brandModel}` : ""}
          </DialogDescription>
        </DialogHeader>
        <form noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(new FormData(e.currentTarget));
          }}
        >
          <input type="hidden" name="assetId" value={asset.id} />
          <Field label="Employee" htmlFor="userId" error={fieldErrors.userId} required>
            <NativeSelect id="userId" name="userId" defaultValue="">
              <option value="" disabled>
                Select employee
              </option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                  {e.department ? ` — ${e.department}` : ""}
                </option>
              ))}
            </NativeSelect>
            {employees.length === 0 && <p className="text-xs text-amber-700">No active employees yet. Add employees first.</p>}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Assignment date" htmlFor="assignedAt" error={fieldErrors.assignedAt} required>
              <Input id="assignedAt" name="assignedAt" type="date" defaultValue={today} />
            </Field>
            <Field label="Expected return date" htmlFor="expectedReturnDate" error={fieldErrors.expectedReturnDate}>
              <Input id="expectedReturnDate" name="expectedReturnDate" type="date" />
            </Field>
          </div>
          <Field label="Condition at assignment" htmlFor="conditionAtAssignment" error={fieldErrors.conditionAtAssignment} required>
            <NativeSelect id="conditionAtAssignment" name="conditionAtAssignment" defaultValue={asset.condition || "GOOD"}>
              {ASSET_CONDITIONS.map((c) => (
                <option key={c} value={c}>
                  {ASSET_CONDITION_LABEL[c]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Notes" htmlFor="notes" error={fieldErrors.notes}>
            <Textarea id="notes" name="notes" rows={2} placeholder="Optional, e.g. with charger and bag" />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || employees.length === 0}>
              {pending && <Loader2 className="animate-spin" />}
              Assign asset
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
