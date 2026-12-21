"use client";

import { ArrowLeftRight, Loader2 } from "lucide-react";
import { transferAssetAction } from "@/actions/assets";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ASSET_CONDITION_LABEL, ASSET_CONDITIONS } from "@/lib/constants";

/** Hand an assigned asset straight to another employee; the old assignment stays in history. */
export function TransferDialog({ asset, assignment, employees, today, open, onOpenChange }) {
  const { run, pending, fieldErrors, setFieldErrors } = useServerAction(transferAssetAction, { onSuccess: () => onOpenChange(false) });
  const options = employees.filter((e) => e.id !== assignment.userId);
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
            <ArrowLeftRight className="size-5 text-sky-600" /> Transfer {asset.name}
          </DialogTitle>
          <DialogDescription>
            {asset.assetTag}, currently with {assignment.userName}
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(new FormData(e.currentTarget));
          }}
        >
          <input type="hidden" name="assignmentId" value={assignment.id} />
          <Field label="Transfer to" htmlFor="toUserId" error={fieldErrors.toUserId} required>
            <NativeSelect id="toUserId" name="toUserId" defaultValue="">
              <option value="" disabled>
                Select employee
              </option>
              {options.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                  {e.department ? ` — ${e.department}` : ""}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Transfer date" htmlFor="transferredAt" error={fieldErrors.transferredAt} required>
              <Input id="transferredAt" name="transferredAt" type="date" defaultValue={today} />
            </Field>
            <Field label="Condition" htmlFor="condition" error={fieldErrors.condition} required>
              <NativeSelect id="condition" name="condition" defaultValue={asset.condition || "GOOD"}>
                {ASSET_CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {ASSET_CONDITION_LABEL[c]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <Field label="Notes" htmlFor="transfer-notes" error={fieldErrors.notes}>
            <Textarea id="transfer-notes" name="notes" rows={2} placeholder="Optional, e.g. moved to the sales team" />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || options.length === 0}>
              {pending && <Loader2 className="animate-spin" />}
              Transfer asset
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
