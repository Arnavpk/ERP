"use client";

import { useRef, useState } from "react";
import { Car, Loader2 } from "lucide-react";
import { requestCarAction } from "@/actions/cars";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { minutesToHHMM, minutesToLabel } from "@/lib/dates";

const TIMES = Array.from({ length: 48 }, (_, i) => i * 30);

export function CarRequestForm({ today, maxDate, defaultStart, hasPhone }) {
  const formRef = useRef(null);
  const [start, setStart] = useState(defaultStart);
  const [end, setEnd] = useState(Math.min(defaultStart + 120, 23 * 60 + 30));
  const { run, pending, fieldErrors } = useServerAction(requestCarAction, { onSuccess: () => formRef.current?.reset() });

  return (
    <form
      ref={formRef}
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(new FormData(e.currentTarget));
      }}
    >
      <Field label="Date" htmlFor="date" error={fieldErrors.date} required>
        <Input id="date" name="date" type="date" min={today} max={maxDate} defaultValue={today} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Pickup time" htmlFor="startTime" error={fieldErrors.startTime} required>
          <NativeSelect
            id="startTime"
            name="startTime"
            value={minutesToHHMM(start)}
            onChange={(e) => {
              const [h, m] = e.target.value.split(":").map(Number);
              const v = h * 60 + m;
              setStart(v);
              if (end <= v) setEnd(Math.min(v + 60, 24 * 60));
            }}
          >
            {TIMES.map((m) => (
              <option key={m} value={minutesToHHMM(m)}>
                {minutesToLabel(m)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Return by" htmlFor="endTime" error={fieldErrors.endTime} hint="When the car is free again" required>
          <NativeSelect
            id="endTime"
            name="endTime"
            value={minutesToHHMM(end)}
            onChange={(e) => {
              const [h, m] = e.target.value.split(":").map(Number);
              setEnd(h * 60 + m);
            }}
          >
            {[...TIMES.slice(1), 24 * 60].filter((m) => m > start).map((m) => (
              <option key={m} value={minutesToHHMM(m)}>
                {m === 24 * 60 ? "Midnight" : minutesToLabel(m)}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <Field label="Pickup location" htmlFor="pickupLocation" error={fieldErrors.pickupLocation} required>
        <Input id="pickupLocation" name="pickupLocation" maxLength={200} placeholder="e.g. Office main gate" />
      </Field>
      <Field label="Drop location" htmlFor="dropLocation" error={fieldErrors.dropLocation} required>
        <Input id="dropLocation" name="dropLocation" maxLength={200} placeholder="e.g. Pune Airport" />
      </Field>
      <div className="grid grid-cols-[110px_1fr] gap-3">
        <Field label="Passengers" htmlFor="passengers" error={fieldErrors.passengers} required>
          <Input id="passengers" name="passengers" type="number" min="1" defaultValue="1" inputMode="numeric" />
        </Field>
        <Field label="Purpose" htmlFor="purpose" error={fieldErrors.purpose} required>
          <Input id="purpose" name="purpose" maxLength={200} placeholder="e.g. Client visit" />
        </Field>
      </div>
      <Field label="Notes" htmlFor="car-notes" error={fieldErrors.notes}>
        <Textarea id="car-notes" name="notes" rows={2} placeholder="Optional — luggage, return trip, flight number…" />
      </Field>
      {!hasPhone && (
        <p className="rounded-md bg-amber-50 p-2.5 text-xs text-amber-800">
          Your WhatsApp number isn’t on file, so the admin can’t send you the car details on WhatsApp. Ask your office admin to add it.
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Car />}
        Request a car
      </Button>
    </form>
  );
}
