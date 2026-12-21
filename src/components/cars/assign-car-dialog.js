"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import { assignCarAction } from "@/actions/cars";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { WhatsAppButton } from "./whatsapp-button";

/**
 * request: serialized car request. carOptions: [{ id, label, available, reason, defaultDriverName, defaultDriverPhone }]
 * After assigning, the dialog switches to a "send on WhatsApp" step.
 */
export function AssignCarDialog({ request, carOptions, open, onOpenChange }) {
  const firstFree = request.carId ? String(request.carId) : String(carOptions.find((c) => c.available)?.id ?? "");
  const [carId, setCarId] = useState(firstFree);
  const selected = carOptions.find((c) => String(c.id) === carId);
  const [driverName, setDriverName] = useState(request.driverName ?? selected?.defaultDriverName ?? "");
  const [driverPhone, setDriverPhone] = useState(request.driverPhone ?? selected?.defaultDriverPhone ?? "");
  const [done, setDone] = useState(null);
  const router = useRouter();
  const { run, pending, fieldErrors, setFieldErrors } = useServerAction(assignCarAction, { onSuccess: (res) => setDone(res.trip) });

  function pickCar(id) {
    setCarId(id);
    const car = carOptions.find((c) => String(c.id) === id);
    // Pre-fill the car's usual driver (admin can still change or clear it).
    setDriverName(car?.defaultDriverName || "");
    setDriverPhone(car?.defaultDriverPhone || "");
  }

  function close(o) {
    onOpenChange(o);
    if (!o) {
      setFieldErrors({});
      if (done) router.refresh(); // update lists and badges once the admin is finished here
      setDone(null);
    }
  }

  const anyFree = carOptions.some((c) => c.available);

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        {done ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <CheckCircle2 className="size-5 text-emerald-600" /> Car assigned
              </DialogTitle>
              <DialogDescription>Send the car and driver details to {done.userName} on WhatsApp.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <WhatsAppButton
                url={done.whatsappUrl}
                requestId={done.id}
                label={`Send to ${done.userName.split(" ")[0]} on WhatsApp`}
                size="lg"
                className="w-full"
                refresh={false}
                missingHint={`${done.userName} has no valid WhatsApp number. Add it under Employees.`}
              />
              {!done.whatsappUrl && <p className="text-xs text-amber-700">{done.userName} has no valid WhatsApp number. Add it under Employees, then send from the Trips tab.</p>}
              {done.driverWhatsappUrl && (
                <WhatsAppButton url={done.driverWhatsappUrl} requestId={done.id} track={false} refresh={false} variant="outline" size="lg" className="w-full" label={`Send trip to driver ${done.driverName?.split(" ")[0] || ""}`} />
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => close(false)}>
                Done
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{request.carId ? "Change car" : "Assign a car"}</DialogTitle>
              <DialogDescription>
                {request.userName} · {request.dateLabel}, {request.timeLabel} · {request.passengers} passenger{request.passengers === 1 ? "" : "s"}
                <br />
                {request.pickupLocation} → {request.dropLocation}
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
              <input type="hidden" name="requestId" value={request.id} />
              <Field label="Car" htmlFor="carId" error={fieldErrors.carId} required>
                <NativeSelect id="carId" name="carId" value={carId} onChange={(e) => pickCar(e.target.value)}>
                  <option value="" disabled>
                    {anyFree ? "Select a car" : "No car is free for this time"}
                  </option>
                  {carOptions.map((c) => (
                    <option key={c.id} value={c.id} disabled={!c.available && String(c.id) !== String(request.carId)}>
                      {c.label} — {c.available ? `${c.seats} seats, free` : c.reason}
                    </option>
                  ))}
                </NativeSelect>
                {carOptions.length === 0 && <p className="text-xs text-amber-700">No cars yet. Add cars in the Fleet tab.</p>}
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Driver name" htmlFor="driverName" error={fieldErrors.driverName} hint="Optional">
                  <Input id="driverName" name="driverName" value={driverName} onChange={(e) => setDriverName(e.target.value)} />
                </Field>
                <Field label="Driver phone" htmlFor="driverPhone" error={fieldErrors.driverPhone} hint="Optional">
                  <Input id="driverPhone" name="driverPhone" type="tel" value={driverPhone} onChange={(e) => setDriverPhone(e.target.value)} />
                </Field>
              </div>
              <Field label="Note for the employee" htmlFor="adminNote" error={fieldErrors.adminNote} hint="Included in the WhatsApp message.">
                <Textarea id="adminNote" name="adminNote" rows={2} defaultValue={request.adminNote || ""} placeholder="e.g. Driver will wait at Gate 2" />
              </Field>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => close(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={pending || !carId}>
                  {pending && <Loader2 className="animate-spin" />}
                  {request.carId ? "Save changes" : "Assign car"}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
