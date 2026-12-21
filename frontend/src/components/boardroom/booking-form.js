"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { requestBookingAction } from "@/actions/boardroom";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { addDaysISO, formatDayLabel, formatLongDay, minutesToHHMM, minutesToLabel } from "@/lib/dates";
import { SLOT_MINUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

const SLOT_STYLE = {
  free: "border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-400 hover:bg-emerald-100",
  requested: "border-amber-200 bg-amber-50 text-amber-800 hover:border-amber-400",
  mine: "border-sky-200 bg-sky-50 text-sky-800",
  booked: "border-zinc-200 bg-zinc-100 text-zinc-500 line-through",
  blocked: "border-zinc-200 bg-zinc-100 text-zinc-500",
  past: "border-transparent bg-zinc-50 text-zinc-300",
  closed: "border-transparent bg-zinc-50 text-zinc-300",
};
const SELECTABLE = new Set(["free", "requested"]);

export function BookingForm({ room, date, minDate, maxDate, slots, closedDay, initialStart = null, initialEnd = null, attendees = 2, amenityIds = [], query = {} }) {
  const router = useRouter();
  const okStart = initialStart != null && slots.some((s) => s.minute === initialStart && SELECTABLE.has(s.state));
  const okEnd = okStart && initialEnd != null && slots.filter((s) => s.minute >= initialStart && s.minute < initialEnd).every((s) => SELECTABLE.has(s.state)) && initialEnd <= room.closeMinute;
  const [start, setStart] = useState(okStart ? initialStart : null);
  const [end, setEnd] = useState(okEnd ? initialEnd : null);
  const formRef = useRef(null);

  const { run, pending, fieldErrors } = useServerAction(requestBookingAction, {
    onSuccess: () => {
      setStart(null);
      setEnd(null);
      router.push("/my-requests");
    },
  });

  const startOptions = slots.filter((s) => SELECTABLE.has(s.state)).map((s) => s.minute);
  // End options: consecutive selectable slots after start, up to the next unavailable slot or closing time.
  const endOptions = useMemo(() => {
    if (start == null) return [];
    const out = [];
    const idx = slots.findIndex((s) => s.minute === start);
    for (let i = idx; i < slots.length && SELECTABLE.has(slots[i].state); i++) out.push(slots[i].minute + SLOT_MINUTES);
    return out;
  }, [start, slots]);

  function pickStart(minute, fromSlot = false) {
    setStart(minute);
    // On phones the form sits below the slot grid — bring it into view after a slot is tapped.
    if (fromSlot && window.innerWidth < 1024) setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    const idx = slots.findIndex((s) => s.minute === minute);
    const next = slots[idx + 1];
    // Default to 1 hour when the next slot is free, otherwise 30 minutes.
    setEnd(next && SELECTABLE.has(next.state) ? minute + 2 * SLOT_MINUTES : minute + SLOT_MINUTES);
  }

  function goTo(d) {
    setStart(null);
    setEnd(null);
    const p = new URLSearchParams(Object.entries({ ...query, date: d }).filter(([, v]) => v !== undefined && v !== null && v !== ""));
    router.push(`/boardroom/book?${p}`, { scroll: false });
  }

  const inRange = (s) => start != null && end != null && s.minute >= start && s.minute < end;
  const quickDays = Array.from({ length: 7 }, (_, i) => addDaysISO(minDate, i));

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <Card>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="icon-sm" onClick={() => goTo(addDaysISO(date, -1))} disabled={date <= minDate} aria-label="Previous day">
              <ChevronLeft />
            </Button>
            <Input type="date" value={date} min={minDate} max={maxDate} onChange={(e) => e.target.value && goTo(e.target.value)} className="w-44" aria-label="Date" />
            <Button variant="outline" size="icon-sm" onClick={() => goTo(addDaysISO(date, 1))} disabled={date >= maxDate} aria-label="Next day">
              <ChevronRight />
            </Button>
            <span className="text-sm font-medium">{formatLongDay(date)}</span>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {quickDays.map((d) => (
              <button
                key={d}
                onClick={() => goTo(d)}
                className={cn(
                  "shrink-0 rounded-md border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-accent",
                  d === date && "border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-800"
                )}
              >
                {d === minDate ? "Today" : formatDayLabel(d)}
              </button>
            ))}
          </div>

          {closedDay ? (
            <p className="rounded-lg bg-muted p-6 text-center text-sm text-muted-foreground">{room.name} is closed on this day. Please pick another date or room.</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Tap a green slot to choose your start time.</p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6">
                {slots.map((s) => {
                  const selectable = SELECTABLE.has(s.state);
                  return (
                    <button
                      key={s.minute}
                      type="button"
                      disabled={!selectable}
                      onClick={() => pickStart(s.minute, true)}
                      className={cn(
                        "rounded-md border px-2 py-2 text-xs font-medium tabular-nums transition-colors disabled:cursor-not-allowed",
                        SLOT_STYLE[s.state],
                        inRange(s) && "border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-900 hover:text-white"
                      )}
                      title={s.state}
                    >
                      {minutesToLabel(s.minute)}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <Legend className="bg-emerald-100 ring-emerald-300" label="Available" />
                <Legend className="bg-amber-100 ring-amber-300" label="Someone has requested (awaiting approval)" />
                <Legend className="bg-sky-100 ring-sky-300" label="Your pending request" />
                <Legend className="bg-zinc-200 ring-zinc-300" label="Booked / unavailable" />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card ref={formRef} className="h-fit scroll-mt-20 lg:sticky lg:top-20">
        <CardContent>
          <form noValidate
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(new FormData(e.currentTarget));
            }}
          >
            <div>
              <h2 className="font-semibold">Request {room.name}</h2>
              <p className="text-sm text-muted-foreground">{formatLongDay(date)}</p>
            </div>
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="roomId" value={room.id} />
            {amenityIds.map((a) => (
              <input key={a} type="hidden" name="amenityIds" value={a} />
            ))}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start time" htmlFor="startTime" error={fieldErrors.startTime} required>
                <NativeSelect id="startTime" name="startTime" value={start != null ? minutesToHHMM(start) : ""} onChange={(e) => pickStart(Number(e.target.value.split(":")[0]) * 60 + Number(e.target.value.split(":")[1]))} disabled={closedDay}>
                  <option value="" disabled>
                    Select
                  </option>
                  {startOptions.map((m) => (
                    <option key={m} value={minutesToHHMM(m)}>
                      {minutesToLabel(m)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="End time" htmlFor="endTime" error={fieldErrors.endTime} required>
                <NativeSelect id="endTime" name="endTime" value={end != null ? minutesToHHMM(end) : ""} onChange={(e) => setEnd(Number(e.target.value.split(":")[0]) * 60 + Number(e.target.value.split(":")[1]))} disabled={start == null}>
                  <option value="" disabled>
                    Select
                  </option>
                  {endOptions.map((m) => (
                    <option key={m} value={minutesToHHMM(m)}>
                      {minutesToLabel(m)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </div>
            <Field label="Meeting title / purpose" htmlFor="title" error={fieldErrors.title} required>
              <Input id="title" name="title" maxLength={150} placeholder="e.g. Client review with Acme" />
            </Field>
            <Field label="Number of attendees" htmlFor="attendees" error={fieldErrors.attendees} hint={`Room seats up to ${room.capacity}.`} required>
              <Input id="attendees" name="attendees" type="number" min="1" max={room.capacity} defaultValue={Math.min(attendees, room.capacity)} inputMode="numeric" />
            </Field>
            <Field label="Notes" htmlFor="notes" error={fieldErrors.notes}>
              <Textarea id="notes" name="notes" rows={2} placeholder="Optional, e.g. client visitors" />
            </Field>
            <Button type="submit" disabled={pending || start == null || end == null || closedDay}>
              {pending ? <Loader2 className="animate-spin" /> : <CalendarCheck />}
              Submit booking request
            </Button>
            <p className="text-xs text-muted-foreground">All requests need admin approval. You’ll get a notification when it’s approved or rejected.</p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

function Legend({ className, label }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("size-3 rounded-sm ring-1", className)} />
      {label}
    </span>
  );
}
