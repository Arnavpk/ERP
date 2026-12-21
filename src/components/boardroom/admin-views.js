// Server components for the meeting-room admin pages: booking requests, availability and history.
import Link from "next/link";
import { CalendarClock, CalendarDays, Clock, DoorOpen, Users } from "lucide-react";
import { can } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { param, cn } from "@/lib/utils";
import { addDaysISO, dbDateToISO, formatDateOnly, formatDateTime, isValidISODate, isoToDbDate, startOfWeekISO, timeRangeLabel, todayISO } from "@/lib/dates";
import { BOOKING_STATUS_LABEL } from "@/lib/constants";
import { getRooms, isPastSlot, serializeRoom } from "@/lib/boardroom";
import { PageHeader } from "@/components/common/page-header";
import { TabLinks } from "@/components/common/tab-links";
import { EmptyState } from "@/components/common/empty-state";
import { FilterBar } from "@/components/common/filter-bar";
import { BookingStatusBadge } from "@/components/common/status-badges";
import { Pagination, PAGE_SIZE, pageFromParams } from "@/components/common/pagination";
import { ReviewActions } from "@/components/boardroom/review-actions";
import { BookingAdminActions } from "@/components/boardroom/booking-admin-actions";
import { BlockTimeDialog } from "@/components/boardroom/block-time-dialog";
import { WeekCalendar } from "@/components/boardroom/week-calendar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const ACTION_LABEL = { APPROVED: "Approved", REJECTED: "Rejected", CANCELLED: "Cancelled", UPDATED: "Changed", WITHDRAWN: "Withdrawn" };

export function serializeBooking(b) {
  const date = dbDateToISO(b.date);
  return {
    id: b.id,
    roomId: b.roomId,
    roomName: b.room?.name,
    date,
    startMinute: b.startMinute,
    endMinute: b.endMinute,
    title: b.title,
    notes: b.notes,
    attendees: b.attendees,
    status: b.status,
    type: b.type,
    userName: b.user?.name,
    when: `${formatDateOnly(date)}, ${timeRangeLabel(b.startMinute, b.endMinute)}`,
  };
}

/** Shared header + tabs. Returns the office's rooms for the view. */
export async function MeetingRoomsShell({ user, active, sp, children }) {
  const rooms = (await getRooms(user.officeId)).map(serializeRoom);
  const pendingCount = await prisma.meetingRoomBooking.count({ where: { officeId: user.officeId, status: "PENDING" } });
  const canManage = can(user, "meeting_rooms.manage");
  const roomParam = Number(param(sp, "room")) || undefined;
  return (
    <>
      <PageHeader
        title="Meeting rooms"
        description={`${rooms.filter((r) => r.isActive).length} room(s) accepting requests`}
        actions={canManage && rooms.length > 0 ? <BlockTimeDialog rooms={rooms.filter((r) => r.isActive)} today={todayISO()} defaultRoomId={roomParam} /> : null}
      />
      <TabLinks
        active={active}
        tabs={[
          { value: "requests", label: "Booking requests", href: "/boardroom", count: pendingCount, countTone: pendingCount ? "warning" : undefined },
          { value: "availability", label: "Room availability", href: "/boardroom/availability" },
          { value: "history", label: "Booking history", href: "/boardroom/history" },
        ]}
      />
      {rooms.length === 0 ? (
        <Card>
          <EmptyState icon={DoorOpen} title="No meeting rooms yet" description="The office Admin adds rooms under Room configuration." />
        </Card>
      ) : (
        children(rooms)
      )}
    </>
  );
}

export async function PendingRequests({ user, rooms, sp }) {
  const roomId = Number(param(sp, "room")) || undefined;
  const pending = await prisma.meetingRoomBooking.findMany({
    where: { officeId: user.officeId, status: "PENDING", ...(roomId ? { roomId } : {}) },
    include: { user: { select: { name: true, department: true } }, room: true, requestedAmenities: { include: { amenity: true } } },
    orderBy: [{ date: "asc" }, { startMinute: "asc" }],
  });
  const dates = [...new Set(pending.map((p) => dbDateToISO(p.date)))];
  const approved = dates.length
    ? await prisma.meetingRoomBooking.findMany({ where: { officeId: user.officeId, status: "APPROVED", date: { in: dates.map(isoToDbDate) } }, select: { roomId: true, date: true, startMinute: true, endMinute: true, title: true } })
    : [];
  const active = rooms.filter((r) => r.isActive);

  return (
    <>
      <RoomFilter rooms={rooms} active={roomId} base="/boardroom" />
      {pending.length === 0 ? (
        <Card>
          <EmptyState icon={CalendarClock} title="No pending requests" description="New booking requests from employees will appear here." />
        </Card>
      ) : (
        <div className="grid gap-3">
          {pending.map((p) => {
            const b = serializeBooking(p);
            const overlaps = (o) => o.roomId === p.roomId && dbDateToISO(o.date) === b.date && o.startMinute < b.endMinute && o.endMinute > b.startMinute;
            const clash = approved.find(overlaps);
            const competing = pending.filter((o) => o.id !== p.id && overlaps(o)).length;
            const past = isPastSlot(b.date, b.startMinute);
            const hint = clash ? `Overlaps approved "${clash.title}"` : past ? "Time has passed" : undefined;
            return (
              <Card key={p.id}>
                <CardContent className="flex flex-col gap-4 py-4 md:flex-row md:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{b.title}</p>
                      <Badge variant="outline">
                        <DoorOpen /> {p.room.name}
                      </Badge>
                      {clash && <Badge variant="danger">Conflicts with approved booking</Badge>}
                      {!clash && competing > 0 && <Badge variant="warning">{competing} other request(s) for this time</Badge>}
                      {past && <Badge variant="neutral">Time passed</Badge>}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <CalendarDays className="size-3.5" />
                        {formatDateOnly(b.date)}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Clock className="size-3.5" />
                        {timeRangeLabel(b.startMinute, b.endMinute)}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Users className="size-3.5" />
                        {b.attendees} of {p.room.capacity} seats
                      </span>
                    </div>
                    {p.requestedAmenities.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Needs: {p.requestedAmenities.map((a) => a.amenity.name).join(", ")}</p>}
                    <p className="mt-1.5 text-sm">
                      <span className="font-medium">{p.user.name}</span>
                      {p.user.department && <span className="text-muted-foreground"> · {p.user.department}</span>}
                      <span className="text-muted-foreground"> · requested {formatDateTime(p.createdAt)}</span>
                    </p>
                    {b.notes && <p className="mt-1.5 text-sm text-muted-foreground">“{b.notes}”</p>}
                    {clash && <p className="mt-1.5 text-xs text-red-700">Overlaps “{clash.title}” ({timeRangeLabel(clash.startMinute, clash.endMinute)}). Move it to another room, reschedule or reject.</p>}
                  </div>
                  <div className="flex items-center gap-1">
                    <ReviewActions booking={b} canApprove={!clash && !past} approveHint={hint} />
                    <BookingAdminActions booking={b} rooms={active} />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

export async function Availability({ user, rooms, sp }) {
  const today = todayISO();
  const room = rooms.find((r) => r.id === Number(param(sp, "room"))) || rooms.find((r) => r.isActive) || rooms[0];
  const weekParam = param(sp, "week");
  const weekStart = startOfWeekISO(isValidISODate(weekParam) ? weekParam : today);
  const bookings = await prisma.meetingRoomBooking.findMany({
    where: { officeId: user.officeId, roomId: room.id, status: { in: ["APPROVED", "PENDING"] }, date: { gte: isoToDbDate(weekStart), lte: isoToDbDate(addDaysISO(weekStart, 6)) } },
    include: { user: { select: { name: true } } },
    orderBy: [{ date: "asc" }, { startMinute: "asc" }],
  });
  return (
    <>
      <RoomFilter rooms={rooms} active={room.id} base="/boardroom/availability" extra={weekParam ? { week: weekParam } : {}} required />
      <Card>
        <CardContent>
          <p className="mb-3 text-sm text-muted-foreground">
            {room.name}
            {room.location ? ` · ${room.location}` : ""} · seats {room.capacity} · {timeRangeLabel(room.openMinute, room.closeMinute)}
            {room.amenities.length ? ` · ${room.amenities.map((a) => a.name).join(", ")}` : ""}
            {!room.isActive && " · not accepting requests"}
          </p>
          <WeekCalendar weekStart={weekStart} today={today} room={room} bookings={bookings.map(serializeBooking)} />
        </CardContent>
      </Card>
    </>
  );
}

export async function History({ user, rooms, sp }) {
  const today = todayISO();
  const roomId = Number(param(sp, "room")) || undefined;
  const status = param(sp, "status");
  const when = param(sp, "when") || "all";
  const q = param(sp, "q").trim();
  const from = param(sp, "from");
  const to = param(sp, "to");
  const page = pageFromParams(sp);
  const where = {
    officeId: user.officeId,
    ...(roomId ? { roomId } : {}),
    ...(BOOKING_STATUS_LABEL[status] ? { status } : {}),
    ...(when === "upcoming" ? { date: { gte: isoToDbDate(today) } } : when === "past" ? { date: { lt: isoToDbDate(today) } } : {}),
    ...(isValidISODate(from) || isValidISODate(to) ? { date: { ...(isValidISODate(from) ? { gte: isoToDbDate(from) } : {}), ...(isValidISODate(to) ? { lte: isoToDbDate(to) } : {}) } } : {}),
    ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { user: { name: { contains: q, mode: "insensitive" } } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.meetingRoomBooking.findMany({
      where,
      include: { user: { select: { name: true } }, room: true, approvals: { include: { actor: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 1 } },
      orderBy: when === "upcoming" ? [{ date: "asc" }, { startMinute: "asc" }] : [{ date: "desc" }, { startMinute: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.meetingRoomBooking.count({ where }),
  ]);
  const active = rooms.filter((r) => r.isActive);

  return (
    <Card>
      <div className="border-b p-3">
        <FilterBar
          placeholder="Search title or employee…"
          dateRange
          filters={[
            { name: "room", label: "All rooms", options: rooms.map((r) => ({ value: String(r.id), label: r.name })) },
            { name: "when", label: "All dates", options: [{ value: "upcoming", label: "Upcoming" }, { value: "past", label: "Past" }] },
            { name: "status", label: "All statuses", options: Object.entries(BOOKING_STATUS_LABEL).map(([value, label]) => ({ value, label })) },
          ]}
        />
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No bookings found" />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date & time</TableHead>
                <TableHead>Meeting</TableHead>
                <TableHead className="hidden sm:table-cell">Room</TableHead>
                <TableHead className="hidden md:table-cell">Requested by</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Last decision</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const b = serializeBooking(r);
                const editable = ["APPROVED", "PENDING"].includes(r.status) && !isPastSlot(b.date, b.endMinute);
                const last = r.approvals[0];
                return (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap">
                      <p className="font-medium">{formatDateOnly(b.date)}</p>
                      <p className="text-xs text-muted-foreground">{timeRangeLabel(b.startMinute, b.endMinute)}</p>
                    </TableCell>
                    <TableCell>
                      <p className="font-medium">{b.title}</p>
                      <p className="text-xs text-muted-foreground">{r.type === "BLOCKED" ? "Blocked by admin" : `${r.attendees} attendees`}</p>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">{r.room.name}</TableCell>
                    <TableCell className="hidden md:table-cell">{r.user.name}</TableCell>
                    <TableCell>{r.type === "BLOCKED" && r.status === "APPROVED" ? <Badge variant="neutral">Blocked</Badge> : <BookingStatusBadge status={r.status} />}</TableCell>
                    <TableCell className="hidden max-w-xs text-xs text-muted-foreground lg:table-cell">
                      {last ? (
                        <>
                          {ACTION_LABEL[last.action]} by {last.actor.name}, {formatDateTime(last.createdAt)}
                          {last.note && <span className="block truncate">{last.note}</span>}
                        </>
                      ) : (
                        r.rejectionReason || r.cancellationReason || "—"
                      )}
                    </TableCell>
                    <TableCell className="text-right">{editable && <BookingAdminActions booking={b} rooms={active} />}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <Pagination page={page} total={total} basePath="/boardroom/history" params={{ room: roomId, status, when: param(sp, "when"), q, from, to }} />
        </>
      )}
    </Card>
  );
}

function RoomFilter({ rooms, active, base, extra = {}, required = false }) {
  const href = (id) => {
    const p = new URLSearchParams({ ...extra, ...(id ? { room: String(id) } : {}) });
    return `${base}${p.toString() ? `?${p}` : ""}`;
  };
  return (
    <div className="mb-4 flex flex-wrap gap-1.5">
      {!required && (
        <Link href={href()} scroll={false} className={cn("rounded-full border px-3 py-1 text-xs font-medium text-muted-foreground hover:bg-accent", !active && "border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-800")}>
          All rooms
        </Link>
      )}
      {rooms.map((r) => (
        <Link key={r.id} href={href(r.id)} scroll={false} className={cn("rounded-full border px-3 py-1 text-xs font-medium text-muted-foreground hover:bg-accent", active === r.id && "border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-800", !r.isActive && "opacity-60")}>
          {r.name} · {r.capacity}
        </Link>
      ))}
    </div>
  );
}
