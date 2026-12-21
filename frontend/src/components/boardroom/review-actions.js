"use client";

import { useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { approveBookingAction, rejectBookingAction } from "@/actions/boardroom";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

export function ReviewActions({ booking, canApprove = true, approveHint }) {
  const [rejectOpen, setRejectOpen] = useState(false);
  const approve = useServerAction(approveBookingAction);
  const reject = useServerAction(rejectBookingAction, { onSuccess: () => setRejectOpen(false) });

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button size="sm" variant="outline" onClick={() => setRejectOpen(true)} disabled={approve.pending}>
        <X /> Reject
      </Button>
      <Button size="sm" variant="success" onClick={() => approve.run(booking.id)} disabled={!canApprove || approve.pending} title={approveHint}>
        {approve.pending ? <Loader2 className="animate-spin" /> : <Check />} Approve
      </Button>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject request?</DialogTitle>
            <DialogDescription>
              “{booking.title}” by {booking.userName} · {booking.when}
            </DialogDescription>
          </DialogHeader>
          <form noValidate
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              reject.run(new FormData(e.currentTarget));
            }}
          >
            <input type="hidden" name="bookingId" value={booking.id} />
            <Field label="Reason" htmlFor={`reason-${booking.id}`} hint="Optional — shown to the employee.">
              <Textarea id={`reason-${booking.id}`} name="reason" rows={3} maxLength={255} placeholder="e.g. Room reserved for leadership review" />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRejectOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={reject.pending}>
                {reject.pending && <Loader2 className="animate-spin" />}
                Reject request
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
