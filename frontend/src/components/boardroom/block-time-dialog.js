"use client";

import { useEffect, useState } from "react";
import { Loader2, Lock } from "lucide-react";
import { blockTimeAction } from "@/actions/boardroom";
import { useServerAction } from "@/components/common/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { defaultBlockDate, upcomingStartTimes } from "@/lib/boardroom";
import { SLOT_MINUTES } from "@/lib/constants";
import { hhmmToMinutes, minutesToHHMM, minutesToLabel, todayISO } from "@/lib/dates";

/** rooms: [{ id, name, openMinute, closeMinute }] */
export function BlockTimeDialog({ rooms, defaultRoomId }) {
  const [open, setOpen] = useState(false);
  const { run, pending, fieldErrors, setFieldErrors } = useServerAction(blockTimeAction, { onSuccess: () => setOpen(false) });
  const [roomId, setRoomId] = useState(String(defaultRoomId || rooms[0]?.id || ""));
  const room = rooms.find((r) => String(r.id) === roomId) || rooms[0] || { openMinute: 540, closeMinute: 1140 };
  // The clock and the user's own picks. Anything not picked follows the current date and time,
  // and start times drop off the list as they pass.
  const [now, setNow] = useState(() => new Date());
  const [picked, setPicked] = useState({});
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(timer);
  }, [open]);

  const today = todayISO(now);
  const date = picked.date ?? defaultBlockDate(room, now); // kept as typed: a half-typed date must not be reset
  const starts = upcomingStartTimes(room, date, now);
  const start = starts.includes(picked.start) ? picked.start : starts[0];
  const ends = starts.filter((m) => m >= start).map((m) => Math.min(m + SLOT_MINUTES, room.closeMinute));
  const end = ends.includes(picked.end) ? picked.end : ends.at(-1);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setNow(new Date());
          setPicked({});
        } else setFieldErrors({});
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" disabled={!rooms.length}>
          <Lock /> Block time
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Block a room</DialogTitle>
          <DialogDescription>Mark a time as unavailable (maintenance, leadership meeting, event). Overlapping pending requests are rejected automatically.</DialogDescription>
        </DialogHeader>
        <form noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(new FormData(e.currentTarget));
          }}
        >
          <Field label="Room" htmlFor="block-room" error={fieldErrors.roomId} required>
            <NativeSelect id="block-room" name="roomId" value={roomId} onChange={(e) => setRoomId(e.target.value)}>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Reason" htmlFor="block-title" error={fieldErrors.title} required>
            <Input id="block-title" name="title" placeholder="e.g. AC maintenance" maxLength={150} />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Date" htmlFor="block-date" error={fieldErrors.date} required>
              <Input id="block-date" name="date" type="date" min={today} value={date} onChange={(e) => setPicked((p) => ({ ...p, date: e.target.value }))} />
            </Field>
            <Field label="From" htmlFor="block-start" error={fieldErrors.startTime} required>
              <NativeSelect id="block-start" name="startTime" value={start == null ? "" : minutesToHHMM(start)} disabled={!starts.length} onChange={(e) => setPicked((p) => ({ ...p, start: hhmmToMinutes(e.target.value) }))}>
                {!starts.length && <option value="">None left</option>}
                {starts.map((m) => (
                  <option key={m} value={minutesToHHMM(m)}>
                    {minutesToLabel(m)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="To" htmlFor="block-end" error={fieldErrors.endTime} required>
              <NativeSelect id="block-end" name="endTime" value={end == null ? "" : minutesToHHMM(end)} disabled={!ends.length} onChange={(e) => setPicked((p) => ({ ...p, end: hhmmToMinutes(e.target.value) }))}>
                {!ends.length && <option value="">None left</option>}
                {ends.map((m) => (
                  <option key={m} value={minutesToHHMM(m)}>
                    {minutesToLabel(m)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !starts.length}>
              {pending && <Loader2 className="animate-spin" />}
              Block time
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
