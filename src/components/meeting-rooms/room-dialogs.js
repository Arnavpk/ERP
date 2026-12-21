"use client";

import { useState } from "react";
import { DoorOpen, Pencil, Plus, Power } from "lucide-react";
import { createAmenityAction, createMeetingRoomAction, setAmenityActiveAction, setMeetingRoomActiveAction, updateAmenityAction, updateMeetingRoomAction } from "@/actions/meeting-rooms";
import { FormDialog, RowMenu, useToggle } from "@/components/common/form-dialog";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { WEEKDAYS } from "@/lib/constants";
import { minutesToHHMM, minutesToLabel } from "@/lib/dates";

const TIMES = Array.from({ length: (23 - 6) * 2 + 1 }, (_, i) => 6 * 60 + i * 30);
const chip = "flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm has-[:checked]:border-zinc-900 has-[:checked]:bg-zinc-900 has-[:checked]:text-white";

function RoomFields({ room, amenities, errors }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Room name" htmlFor="room-name" error={errors.name} required>
          <Input id="room-name" name="name" defaultValue={room?.name} placeholder="e.g. Huddle Room 2" autoFocus />
        </Field>
        <Field label="Floor / location" htmlFor="room-location" error={errors.location}>
          <Input id="room-location" name="location" defaultValue={room?.location || ""} placeholder="e.g. 3rd floor, east wing" />
        </Field>
        <Field label="Seating capacity" htmlFor="room-capacity" error={errors.capacity} required>
          <Input id="room-capacity" name="capacity" type="number" min="1" max="500" defaultValue={room?.capacity ?? 6} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Opens at" htmlFor="room-open" error={errors.openTime} required>
            <NativeSelect id="room-open" name="openTime" defaultValue={room?.openTime || "09:00"}>
              {TIMES.map((m) => (
                <option key={m} value={minutesToHHMM(m)}>
                  {minutesToLabel(m)}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Closes at" htmlFor="room-close" error={errors.closeTime} required>
            <NativeSelect id="room-close" name="closeTime" defaultValue={room?.closeTime || "19:00"}>
              {TIMES.map((m) => (
                <option key={m} value={minutesToHHMM(m)}>
                  {minutesToLabel(m)}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
      </div>
      <Field label="Facilities" error={errors.amenityIds} hint={amenities.length ? "What this room has. Employees can ask for these when booking." : "Add facilities (screen, whiteboard…) below the rooms table first."}>
        <div className="flex flex-wrap gap-2">
          {amenities.map((a) => (
            <label key={a.id} className={chip}>
              <input type="checkbox" name="amenityIds" value={a.id} defaultChecked={room?.amenityIds.includes(a.id)} className="sr-only" />
              {a.name}
            </label>
          ))}
        </div>
      </Field>
      <Field label="Working days" error={errors.workingDays} required>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((d) => (
            <label key={d.value} className={chip}>
              <input type="checkbox" name="workingDays" value={d.value} defaultChecked={(room?.workingDays || [1, 2, 3, 4, 5, 6]).includes(d.value)} className="sr-only" />
              {d.short}
            </label>
          ))}
        </div>
      </Field>
      <Field label="Notice for employees" htmlFor="room-notice" error={errors.notice} hint="Optional, shown on the booking page.">
        <Input id="room-notice" name="notice" defaultValue={room?.notice || ""} maxLength={255} placeholder="e.g. Projector under repair this week" />
      </Field>
      <label className="flex items-start gap-3 rounded-lg border p-3">
        <input type="checkbox" name="isActive" defaultChecked={room ? room.isActive : true} className="mt-0.5 size-4 accent-emerald-600" />
        <span className="text-sm">
          <span className="font-medium">Accepting booking requests</span>
          <span className="block text-muted-foreground">Turn off during renovation. Existing bookings are not affected.</span>
        </span>
      </label>
    </>
  );
}

export function NewRoomDialog({ amenities }) {
  const [open, setOpen] = useState(false);
  return (
    <FormDialog open={open} onOpenChange={setOpen} wide title="Add meeting room" action={createMeetingRoomAction} submitLabel="Add room" trigger={<Button><DoorOpen /> Add room</Button>}>
      {(errors) => <RoomFields amenities={amenities} errors={errors} />}
    </FormDialog>
  );
}

export function RoomRowActions({ room, amenities }) {
  const [edit, setEdit] = useState(false);
  const t = useToggle(setMeetingRoomActiveAction, room.id);
  return (
    <>
      <RowMenu label={room.name}>
        <DropdownMenuItem onSelect={() => setEdit(true)}>
          <Pencil /> Edit room
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {room.isActive ? (
          <DropdownMenuItem variant="destructive" onSelect={() => t.setConfirm(true)}>
            <Power /> Stop accepting requests
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={t.activate}>
            <Power /> Accept requests again
          </DropdownMenuItem>
        )}
      </RowMenu>
      <FormDialog open={edit} onOpenChange={setEdit} wide title={`Edit ${room.name}`} action={updateMeetingRoomAction.bind(null, room.id)}>
        {(errors) => <RoomFields room={room} amenities={amenities} errors={errors} />}
      </FormDialog>
      <ConfirmDialog open={t.confirm} onOpenChange={t.setConfirm} title={`Deactivate ${room.name}?`} description="Employees can't request it any more. Existing bookings stay; cancel them from Booking requests if needed." confirmLabel="Deactivate" destructive pending={t.toggle.pending} onConfirm={t.deactivate} />
    </>
  );
}

function AmenityFields({ amenity, errors }) {
  return (
    <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
      <Field label="Facility" htmlFor="amenity-name" error={errors.name} required>
        <Input id="amenity-name" name="name" defaultValue={amenity?.name} placeholder="e.g. Video conferencing" autoFocus />
      </Field>
      <Field label="Order" htmlFor="amenity-order" error={errors.sortOrder}>
        <Input id="amenity-order" name="sortOrder" type="number" min="0" max="999" defaultValue={amenity?.sortOrder ?? 0} />
      </Field>
    </div>
  );
}

export function NewAmenityDialog() {
  const [open, setOpen] = useState(false);
  return (
    <FormDialog open={open} onOpenChange={setOpen} title="Add facility" action={createAmenityAction} submitLabel="Add facility" trigger={<Button variant="outline" size="sm"><Plus /> Add facility</Button>}>
      {(errors) => <AmenityFields errors={errors} />}
    </FormDialog>
  );
}

export function AmenityRowActions({ amenity }) {
  const [edit, setEdit] = useState(false);
  const t = useToggle(setAmenityActiveAction, amenity.id);
  return (
    <>
      <RowMenu label={amenity.name}>
        <DropdownMenuItem onSelect={() => setEdit(true)}>
          <Pencil /> Rename
        </DropdownMenuItem>
        {amenity.isActive ? (
          <DropdownMenuItem variant="destructive" onSelect={t.deactivate}>
            <Power /> Hide from booking
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={t.activate}>
            <Power /> Show again
          </DropdownMenuItem>
        )}
      </RowMenu>
      <FormDialog open={edit} onOpenChange={setEdit} title={`Edit ${amenity.name}`} action={updateAmenityAction.bind(null, amenity.id)}>
        {(errors) => <AmenityFields amenity={amenity} errors={errors} />}
      </FormDialog>
    </>
  );
}
