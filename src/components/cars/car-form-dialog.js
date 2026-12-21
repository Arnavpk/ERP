"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { createCarAction, updateCarAction } from "@/actions/cars";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { CAR_STATUS_LABEL, FUEL_TYPES } from "@/lib/constants";

export function CarFormDialog({ car, trigger, open: controlledOpen, onOpenChange }) {
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = onOpenChange ?? setInnerOpen;
  const editing = !!car;
  const { run, pending, fieldErrors, setFieldErrors } = useServerAction(editing ? updateCarAction.bind(null, car.id) : createCarAction, {
    onSuccess: () => setOpen(false),
  });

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
          <DialogTitle>{editing ? `Edit ${car.name}` : "Add car"}</DialogTitle>
          <DialogDescription>Cars of this office that can be assigned to employee requests.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(new FormData(e.currentTarget));
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Car name / model" htmlFor="car-name" error={fieldErrors.name} required>
              <Input id="car-name" name="name" defaultValue={car?.name} placeholder="e.g. Toyota Innova Crysta" autoFocus />
            </Field>
            <Field label="Registration number" htmlFor="registrationNumber" error={fieldErrors.registrationNumber} required>
              <Input id="registrationNumber" name="registrationNumber" defaultValue={car?.registrationNumber} placeholder="MH 12 AB 1234" className="uppercase" />
            </Field>
            <Field label="Passenger seats" htmlFor="seats" error={fieldErrors.seats} hint="Excluding the driver." required>
              <Input id="seats" name="seats" type="number" min="1" defaultValue={car?.seats ?? 4} />
            </Field>
            <Field label="Colour" htmlFor="color" error={fieldErrors.color}>
              <Input id="color" name="color" defaultValue={car?.color || ""} placeholder="Optional" />
            </Field>
            <Field label="Fuel" htmlFor="fuelType" error={fieldErrors.fuelType}>
              <NativeSelect id="fuelType" name="fuelType" defaultValue={car?.fuelType || ""}>
                <option value="">Not specified</option>
                {FUEL_TYPES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Status" htmlFor="car-status" error={fieldErrors.status} required>
              <NativeSelect id="car-status" name="status" defaultValue={car?.status || "ACTIVE"}>
                {Object.entries(CAR_STATUS_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Default driver" htmlFor="defaultDriverName" error={fieldErrors.defaultDriverName} hint="Pre-filled when assigning this car.">
              <Input id="defaultDriverName" name="defaultDriverName" defaultValue={car?.defaultDriverName || ""} placeholder="Optional" />
            </Field>
            <Field label="Driver's WhatsApp number" htmlFor="defaultDriverPhone" error={fieldErrors.defaultDriverPhone}>
              <Input id="defaultDriverPhone" name="defaultDriverPhone" type="tel" defaultValue={car?.defaultDriverPhone || ""} placeholder="+91 98765 43210" />
            </Field>
            <Field label="Notes" htmlFor="car-notes" error={fieldErrors.notes} className="sm:col-span-2">
              <Textarea id="car-notes" name="notes" rows={2} defaultValue={car?.notes || ""} placeholder="Optional, e.g. FASTag, insurance renewal date" />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {editing ? "Save changes" : "Add car"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
