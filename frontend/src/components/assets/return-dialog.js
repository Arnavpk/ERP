"use client";

import { Loader2, Undo2 } from "lucide-react";
import { returnAssetAction } from "@/actions/assets";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ASSET_CONDITION_LABEL, ASSET_CONDITIONS } from "@/lib/constants";

export function ReturnDialog({ asset, assignment, today, open, onOpenChange }) {
  const { run, pending, fieldErrors, setFieldErrors } = useServerAction(returnAssetAction, { onSuccess: () => onOpenChange(false) });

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
            <Undo2 className="size-5 text-emerald-600" /> Mark as returned
          </DialogTitle>
          <DialogDescription>
            {asset.name} ({asset.assetTag}) from {assignment.userName}
          </DialogDescription>
        </DialogHeader>
        <form noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(new FormData(e.currentTarget));
          }}
        >
          <input type="hidden" name="assignmentId" value={assignment.id} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Return date" htmlFor="returnedAt" error={fieldErrors.returnedAt} required>
              <Input id="returnedAt" name="returnedAt" type="date" defaultValue={today} min={assignment.assignedAt} />
            </Field>
            <Field label="Condition at return" htmlFor="conditionAtReturn" error={fieldErrors.conditionAtReturn} required>
              <NativeSelect id="conditionAtReturn" name="conditionAtReturn" defaultValue="GOOD">
                {ASSET_CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {ASSET_CONDITION_LABEL[c]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <p className="text-xs text-muted-foreground">Returned in Good condition → Available. Damaged or needs maintenance → Under Maintenance.</p>
          <Field label="Notes" htmlFor="returnNotes" error={fieldErrors.returnNotes}>
            <Textarea id="returnNotes" name="returnNotes" rows={2} placeholder="Optional, e.g. screen scratched" />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="success" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              Confirm return
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
