"use client";

import { useState } from "react";
import { Ban, Car, Flag, Loader2, MoreHorizontal, RefreshCw, X } from "lucide-react";
import { cancelCarTripAction, completeCarTripAction, rejectCarRequestAction } from "@/actions/cars";
import { useServerAction } from "@/components/common/use-action";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { AssignCarDialog } from "./assign-car-dialog";
import { WhatsAppButton } from "./whatsapp-button";

function ReasonDialog({ open, onOpenChange, title, description, label, hint, confirmLabel, action, requestId }) {
  const { run, pending } = useServerAction(action, { onSuccess: () => onOpenChange(false) });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(new FormData(e.currentTarget));
          }}
        >
          <input type="hidden" name="requestId" value={requestId} />
          <Field label={label} htmlFor={`reason-${requestId}`} hint={hint}>
            <Textarea id={`reason-${requestId}`} name="reason" rows={3} maxLength={255} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Back
            </Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Pending request: Assign car / Reject. */
export function PendingCarActions({ request, carOptions }) {
  const [dialog, setDialog] = useState(null);
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button size="sm" variant="outline" onClick={() => setDialog("reject")}>
        <X /> Reject
      </Button>
      <Button size="sm" onClick={() => setDialog("assign")} disabled={request.past} title={request.past ? "Trip time has passed" : undefined}>
        <Car /> Assign car
      </Button>
      {dialog === "assign" && <AssignCarDialog request={request} carOptions={carOptions} open onOpenChange={(o) => setDialog(o ? "assign" : null)} />}
      <ReasonDialog
        open={dialog === "reject"}
        onOpenChange={(o) => setDialog(o ? "reject" : null)}
        title="Reject car request?"
        description={`${request.userName} · ${request.dateLabel}, ${request.timeLabel}`}
        label="Reason"
        hint="Optional — shown to the employee."
        confirmLabel="Reject request"
        action={rejectCarRequestAction}
        requestId={request.id}
      />
    </div>
  );
}

/** Assigned trip: WhatsApp, change car, complete, cancel. */
export function AssignedTripActions({ request, carOptions }) {
  const [dialog, setDialog] = useState(null);
  const complete = useServerAction(completeCarTripAction, { onSuccess: () => setDialog(null) });
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <WhatsAppButton
        url={request.whatsappUrl}
        requestId={request.id}
        label={request.whatsappSentAt ? "Resend" : "WhatsApp"}
        variant={request.whatsappSentAt ? "outline" : "success"}
        missingHint={`${request.userName} has no valid WhatsApp number. Add it under Employees.`}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Trip actions">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {request.driverWhatsappUrl && (
            <DropdownMenuItem asChild>
              <a href={request.driverWhatsappUrl} target="_blank" rel="noopener noreferrer">
                <Car /> Send trip to driver
              </a>
            </DropdownMenuItem>
          )}
          {!request.past && (
            <DropdownMenuItem onSelect={() => setDialog("assign")}>
              <RefreshCw /> Change car / driver
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setDialog("complete")}>
            <Flag /> Mark as completed
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDialog("cancel")}>
            <Ban /> Cancel trip
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog === "assign" && <AssignCarDialog request={request} carOptions={carOptions} open onOpenChange={(o) => setDialog(o ? "assign" : null)} />}
      <ConfirmDialog
        open={dialog === "complete"}
        onOpenChange={(o) => setDialog(o ? "complete" : null)}
        title="Mark trip as completed?"
        description={`${request.carName} · ${request.userName} · ${request.dateLabel}`}
        confirmLabel="Mark completed"
        pending={complete.pending}
        onConfirm={() => complete.run(request.id)}
      />
      <ReasonDialog
        open={dialog === "cancel"}
        onOpenChange={(o) => setDialog(o ? "cancel" : null)}
        title="Cancel this trip?"
        description={`${request.carName} for ${request.userName} · ${request.dateLabel}, ${request.timeLabel}`}
        label="Reason"
        hint="Optional — sent to the employee."
        confirmLabel="Cancel trip"
        action={cancelCarTripAction}
        requestId={request.id}
      />
    </div>
  );
}
