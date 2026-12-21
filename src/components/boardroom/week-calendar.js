import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addDaysISO, formatDayLabel, minutesToLabel, timeRangeLabel } from "@/lib/dates";
import { cn } from "@/lib/utils";

const STYLE = {
  APPROVED: "border-emerald-300 bg-emerald-50 text-emerald-900",
  PENDING: "border-dashed border-amber-400 bg-amber-50/90 text-amber-900",
  BLOCKED: "border-zinc-300 bg-zinc-100 text-zinc-700",
};

/** Server-rendered week grid. bookings: [{ id, date, startMinute, endMinute, title, userName, status, type }] */
export function WeekCalendar({ weekStart, today, room, bookings, basePath = "/boardroom/availability" }) {
  const href = (week) => `${basePath}?room=${room.id}${week ? `&week=${week}` : ""}`;
  const days = Array.from({ length: 7 }, (_, i) => addDaysISO(weekStart, i));
  const from = Math.min(room.openMinute, ...bookings.map((b) => b.startMinute));
  const to = Math.max(room.closeMinute, ...bookings.map((b) => b.endMinute));
  const startHour = Math.floor(from / 60);
  const endHour = Math.ceil(to / 60);
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  const PX_PER_MIN = 0.9;
  const height = (endHour - startHour) * 60 * PX_PER_MIN;

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon-sm" asChild>
          <Link href={href(addDaysISO(weekStart, -7))} scroll={false} aria-label="Previous week">
            <ChevronLeft />
          </Link>
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link href={href()} scroll={false}>
            This week
          </Link>
        </Button>
        <Button variant="outline" size="icon-sm" asChild>
          <Link href={href(addDaysISO(weekStart, 7))} scroll={false} aria-label="Next week">
            <ChevronRight />
          </Link>
        </Button>
        <span className="text-sm font-medium">
          {formatDayLabel(days[0])} – {formatDayLabel(days[6])}
        </span>
        <div className="ml-auto flex gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border border-emerald-300 bg-emerald-50" />Approved</span>
          <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border border-dashed border-amber-400 bg-amber-50" />Pending</span>
          <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border border-zinc-300 bg-zinc-100" />Blocked</span>
        </div>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <div className="grid min-w-[820px] grid-cols-[56px_repeat(7,1fr)]">
          <div className="border-b bg-muted/40" />
          {days.map((d) => (
            <div key={d} className={cn("border-b border-l bg-muted/40 px-2 py-2 text-center text-xs font-medium", d === today && "bg-sky-50 text-sky-800")}>
              {formatDayLabel(d)}
              {!room.workingDays.includes(new Date(`${d}T00:00:00Z`).getUTCDay()) && <span className="block text-[10px] font-normal text-muted-foreground">Closed</span>}
            </div>
          ))}
          <div className="relative" style={{ height }}>
            {hours.map((h) => (
              <div key={h} className="absolute right-1.5 -translate-y-1/2 text-[10px] text-muted-foreground" style={{ top: (h - startHour) * 60 * PX_PER_MIN }}>
                {h > startHour && minutesToLabel(h * 60).replace(":00", "")}
              </div>
            ))}
          </div>
          {days.map((d) => (
            <div key={d} className={cn("relative border-l", d === today && "bg-sky-50/30")} style={{ height }}>
              {hours.map((h) => (
                <div key={h} className="absolute inset-x-0 border-t border-dashed border-zinc-100" style={{ top: (h - startHour) * 60 * PX_PER_MIN }} />
              ))}
              {bookings
                .filter((b) => b.date === d)
                .map((b) => {
                  const top = (b.startMinute - startHour * 60) * PX_PER_MIN;
                  const h = Math.max((b.endMinute - b.startMinute) * PX_PER_MIN - 2, 18);
                  const style = b.type === "BLOCKED" ? STYLE.BLOCKED : STYLE[b.status];
                  return (
                    <div
                      key={b.id}
                      className={cn("absolute inset-x-1 overflow-hidden rounded-md border px-1.5 py-1 text-[11px] leading-tight", style)}
                      style={{ top: top + 1, height: h }}
                      title={`${b.title} — ${b.userName} (${timeRangeLabel(b.startMinute, b.endMinute)})`}
                    >
                      <p className="truncate font-semibold">{b.title}</p>
                      <p className="truncate opacity-80">{b.type === "BLOCKED" ? "Blocked" : b.userName}</p>
                      <p className="truncate opacity-70">{timeRangeLabel(b.startMinute, b.endMinute)}</p>
                    </div>
                  );
                })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
