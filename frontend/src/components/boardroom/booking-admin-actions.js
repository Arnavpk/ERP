"use client";

import { useState } from "react";
import { Ban, Loader2, MoreHorizontal, Pencil } from "lucide-react";
import { cancelBookingAction, updateBookingAction } from "@/actions/boardroom";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { minutesToHHMM, minutesToLabel } from "@/lib/dates";

function timeOptions(from, to) {
  const out = [];
  for (let m = from; m <= to; m += 30) out.push(m);
  return out;
}

/** Cancel / reschedule an approved (or pending) booking. Admin only — enforced on the server. */
/** rooms: active rooms of the office [{ id, name, capacity }]; booking.roomId is the current room. */
export function BookingAdminActions({ booking, rooms }) {
  const [dialog, setDialog] = useState(null);
  const cancel = useServerAction(cancelBookingAction, { onSuccess: () => setDialog(null) });
  const update = useServerAction(updateBookingAction.bind(null, booking.id), { onSuccess: () => setDialog(null) });
  const isBlock = booking.type === "BLOCKED";
  const times = timeOptions(0, 24 * 60 - 30);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Booking actions">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {!isBlock && (
            <DropdownMenuItem onSelect={() => setDialog("edit")}>
              <Pencil /> Change room, date or time
            </DropdownMenuItem>
          )}
          {booking.status === "APPROVED" && (
            <DropdownMenuItem variant="destructive" onSelect={() => setDialog("cancel")}>
              <Ban /> {isBlock ? "Remove block" : "Cancel booking"}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={dialog === "cancel"} onOpenChange={(o) => setDialog(o ? "cancel" : null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{isBlock ? "Remove blocked time?" : "Cancel this booking?"}</DialogTitle>
            <DialogDescription>
              “{booking.title}” · {booking.when}
            </DialogDescription>
          </DialogHeader>
          <form noValidate
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              cancel.run(new FormData(e.currentTarget));
            }}
          >
            <input type="hidden" name="bookingId" value={booking.id} />
            {!isBlock && (
              <Field label="Reason" htmlFor={`cancel-${booking.id}`} hint="Optional — sent to the employee.">
                <Textarea id={`cancel-${booking.id}`} name="reason" rows={3} maxLength={255} />
              </Field>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>
                Keep it
              </Button>
              <Button type="submit" variant="destructive" disabled={cancel.pending}>
                {cancel.pending && <Loader2 className="animate-spin" />}
                {isBlock ? "Remove block" : "Cancel booking"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "edit"} onOpenChange={(o) => setDialog(o ? "edit" : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change booking</DialogTitle>
            <DialogDescription>
              {booking.userName} will be notified of the change. Conflicts with approved bookings are checked automatically.
            </DialogDescription>
          </DialogHeader>
          <form noValidate
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              update.run(new FormData(e.currentTarget));
            }}
          >
            <Field label="Meeting title" htmlFor="title" error={update.fieldErrors.title} required>
              <Input id="title" name="title" defaultValue={booking.title} />
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Date" htmlFor="date" error={update.fieldErrors.date} required>
                <Input id="date" name="date" type="date" defaultValue={booking.date} />
              </Field>
              <Field label="Start" htmlFor="startTime" error={update.fieldErrors.startTime} required>
                <NativeSelect id="startTime" name="startTime" defaultValue={minutesToHHMM(booking.startMinute)}>
                  {times.map((m) => (
                    <option key={m} value={minutesToHHMM(m)}>
                      {minutesToLabel(m)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="End" htmlFor="endTime" error={update.fieldErrors.endTime} required>
                <NativeSelect id="endTime" name="endTime" defaultValue={minutesToHHMM(booking.endMinute)}>
                  {times.map((m) => m + 30).map((m) => (
                    <option key={m} value={minutesToHHMM(m)}>
                      {minutesToLabel(m)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </div>
            <div className="grid grid-cols-[1fr_110px] gap-3">
              <Field label="Room" htmlFor="roomId" error={update.fieldErrors.roomId} required>
                <NativeSelect id="roomId" name="roomId" defaultValue={booking.roomId}>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} (seats {r.capacity})
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Attendees" htmlFor="attendees" error={update.fieldErrors.attendees} required>
                <Input id="attendees" name="attendees" type="number" min="1" defaultValue={booking.attendees} />
              </Field>
            </div>
            <input type="hidden" name="notes" value={booking.notes || ""} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={update.pending}>
                {update.pending && <Loader2 className="animate-spin" />}
                Save changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
