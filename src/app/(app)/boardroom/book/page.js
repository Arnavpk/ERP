import Link from "next/link";
import { AlertTriangle, CheckCircle2, DoorOpen, Info, Search, Sparkles, Users } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { param, cn } from "@/lib/utils";
import { addDaysISO, isValidISODate, minutesToHHMM, minutesToLabel, timeRangeLabel, todayISO } from "@/lib/dates";
import { getAmenities, getDaySlots, getRoom, MAX_DAYS_AHEAD, recommendRooms } from "@/lib/boardroom";
import { WEEKDAYS } from "@/lib/constants";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { BookingForm } from "@/components/boardroom/booking-form";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

export const metadata = { title: "Book a meeting room" };

const TIMES = Array.from({ length: (23 - 6) * 2 + 1 }, (_, i) => 6 * 60 + i * 30);
const toMinute = (hhmm) => (/^\d{2}:\d{2}$/.test(hhmm || "") ? Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3)) : null);

export default async function BookRoomPage({ searchParams }) {
  const user = await requirePermission("meeting_rooms.request");
  const sp = await searchParams;
  const today = todayISO();
  const maxDate = addDaysISO(today, MAX_DAYS_AHEAD);
  let date = param(sp, "date");
  if (!isValidISODate(date) || date < today || date > maxDate) date = today;
  const startTime = toMinute(param(sp, "start"));
  let endTime = toMinute(param(sp, "end"));
  if (startTime == null || endTime == null || endTime <= startTime) endTime = null;
  const attendees = Math.min(500, Math.max(1, Number.parseInt(param(sp, "attendees"), 10) || 2));
  const allAmenities = await getAmenities(user.officeId);
  // Facilities come as repeated ?amenity= (the finder form) or one ?amenities=1,3 (links).
  const rawAmenities = [sp.amenity, sp.amenities].flat().filter(Boolean).flatMap((v) => String(v).split(","));
  const amenityIds = [...new Set(rawAmenities.map(Number).filter((n) => allAmenities.some((a) => a.id === n)))];

  const rec = await recommendRooms(user.officeId, { date, startTime: endTime ? startTime : null, endTime, attendees, amenityIds });
  const fitting = [rec.recommended, ...rec.alternatives].filter(Boolean);
  const wanted = Number(param(sp, "room"));
  const selected = fitting.find((r) => r.id === wanted) || (wanted ? null : rec.recommended);
  const roomRecord = selected ? await getRoom(user.officeId, selected.id) : null;
  const daySlots = roomRecord ? await getDaySlots(roomRecord, date, user.id) : null;

  const query = { start: param(sp, "start"), end: param(sp, "end"), attendees: String(attendees), amenities: amenityIds.join(","), room: selected ? String(selected.id) : "" };
  const linkFor = (roomId) => `/boardroom/book?${new URLSearchParams(Object.entries({ ...query, date, room: String(roomId) }).filter(([, v]) => v))}`;
  const hours = (r) => `${WEEKDAYS.filter((d) => r.workingDays.includes(d.value)).map((d) => d.short).join(", ")}, ${timeRangeLabel(r.openMinute, r.closeMinute)}`;

  return (
    <>
      <PageHeader title="Book a meeting room" description="Tell us when and how many people. We suggest the smallest free room that fits, with alternatives." />

      <Card className="mb-4">
        <CardContent>
          <form action="/boardroom/book" method="get" className="grid gap-3 md:grid-cols-[150px_120px_120px_110px_1fr_auto] md:items-end">
            <label className="grid gap-1.5 text-sm font-medium">
              Date
              <Input type="date" name="date" defaultValue={date} min={today} max={maxDate} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              From
              <NativeSelect name="start" defaultValue={param(sp, "start")}>
                <option value="">Any time</option>
                {TIMES.map((m) => (
                  <option key={m} value={minutesToHHMM(m)}>
                    {minutesToLabel(m)}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              To
              <NativeSelect name="end" defaultValue={param(sp, "end")}>
                <option value="">—</option>
                {TIMES.map((m) => (
                  <option key={m} value={minutesToHHMM(m)}>
                    {minutesToLabel(m)}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Attendees
              <Input type="number" name="attendees" min="1" max="500" defaultValue={attendees} />
            </label>
            <fieldset className="grid gap-1.5 text-sm">
              <legend className="mb-1.5 font-medium">Facilities needed</legend>
              <AmenityPicker amenities={allAmenities} selected={amenityIds} />
            </fieldset>
            <Button type="submit">
              <Search /> Find rooms
            </Button>
          </form>
        </CardContent>
      </Card>

      {rec.rooms.length === 0 ? (
        <Card>
          <EmptyState icon={DoorOpen} title="No meeting rooms set up yet" description="Ask your Admin to add the office's rooms." />
        </Card>
      ) : (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {fitting.map((r) => (
              <Link
                key={r.id}
                href={linkFor(r.id)}
                scroll={false}
                className={cn("rounded-lg border bg-card p-4 transition-colors hover:border-zinc-400", selected?.id === r.id && "border-zinc-900 ring-1 ring-zinc-900")}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{r.name}</p>
                    {r.location && <p className="text-xs text-muted-foreground">{r.location}</p>}
                  </div>
                  {r.id === rec.recommended?.id ? (
                    <Badge variant="success">
                      <Sparkles /> Recommended
                    </Badge>
                  ) : (
                    <Badge variant="outline">Alternative</Badge>
                  )}
                </div>
                <p className="mt-2 flex items-center gap-1.5 text-sm">
                  <Users className="size-3.5" /> Seats {r.capacity}
                  {endTime && (
                    <span className="ml-auto flex items-center gap-1 text-xs text-emerald-700">
                      <CheckCircle2 className="size-3.5" /> Free {timeRangeLabel(startTime, endTime)}
                    </span>
                  )}
                </p>
                {r.amenities.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{r.amenities.map((a) => a.name).join(" · ")}</p>}
                {r.hasPendingRequest && <p className="mt-1 text-xs text-amber-700">Someone else has also requested this time.</p>}
                <p className="mt-1 text-xs text-muted-foreground">{hours(r)}</p>
              </Link>
            ))}
            {rec.unavailable.map(({ room: r, reason }) => (
              <div key={r.id} className="rounded-lg border border-dashed bg-muted/30 p-4 text-muted-foreground">
                <p className="font-medium">{r.name}</p>
                <p className="text-sm">Seats {r.capacity}</p>
                <p className="mt-1 text-xs">{reason}</p>
              </div>
            ))}
          </div>

          {!selected ? (
            <Alert variant="warning">
              <AlertTriangle />
              <span>No room fits {attendees} people{amenityIds.length ? " with those facilities" : ""}{endTime ? " at that time" : ""}. Try fewer facilities, another time or another date.</span>
            </Alert>
          ) : (
            <>
              {roomRecord.notice && (
                <Alert variant="info" className="mb-4">
                  <Info />
                  <span>
                    {roomRecord.name}: {roomRecord.notice}
                  </span>
                </Alert>
              )}
              <BookingForm
                key={`${selected.id}-${date}`}
                room={selected}
                date={date}
                minDate={today}
                maxDate={maxDate}
                slots={daySlots.slots}
                closedDay={daySlots.closedDay}
                initialStart={endTime ? startTime : null}
                initialEnd={endTime}
                attendees={attendees}
                amenityIds={amenityIds}
                query={query}
              />
            </>
          )}
        </>
      )}
    </>
  );
}

/** Facility checkboxes for the GET finder form (sent as repeated ?amenity=). */
function AmenityPicker({ amenities, selected }) {
  if (!amenities.length) return <span className="text-muted-foreground">None defined</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {amenities.map((a) => {
        const on = selected.includes(a.id);
        return (
          <label key={a.id} className="flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs has-[:checked]:border-zinc-900 has-[:checked]:bg-zinc-900 has-[:checked]:text-white">
            <input type="checkbox" className="sr-only" name="amenity" value={a.id} defaultChecked={on} />
            {a.name}
          </label>
        );
      })}
    </div>
  );
}
