import Link from "next/link";
import { CalendarPlus, ClipboardList } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { param } from "@/lib/utils";
import { dbDateToISO, formatDateOnly, formatDateTime, isoToDbDate, timeRangeLabel, todayISO } from "@/lib/dates";
import { BOOKING_STATUS_LABEL } from "@/lib/constants";
import { PageHeader } from "@/components/common/page-header";
import { TabLinks } from "@/components/common/tab-links";
import { EmptyState } from "@/components/common/empty-state";
import { BookingStatusBadge } from "@/components/common/status-badges";
import { Pagination, PAGE_SIZE, pageFromParams } from "@/components/common/pagination";
import { WithdrawButton } from "@/components/boardroom/withdraw-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "My Requests" };

export default async function MyRequestsPage({ searchParams }) {
  const user = await requirePermission("meeting_rooms.request");
  const sp = await searchParams;
  const status = BOOKING_STATUS_LABEL[param(sp, "status")] ? param(sp, "status") : "";
  const page = pageFromParams(sp);
  const today = todayISO();

  // Always scoped to the signed-in user.
  const where = { userId: user.id, type: "MEETING", ...(status ? { status } : {}) };
  const [rows, total, counts] = await Promise.all([
    prisma.meetingRoomBooking.findMany({ where, include: { room: { select: { name: true } } }, orderBy: [{ date: "desc" }, { startMinute: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.meetingRoomBooking.count({ where }),
    prisma.meetingRoomBooking.groupBy({ by: ["status"], where: { userId: user.id, type: "MEETING" }, _count: { _all: true } }),
  ]);
  const count = Object.fromEntries(counts.map((c) => [c.status, c._count._all]));
  const all = Object.values(count).reduce((a, b) => a + b, 0);

  return (
    <>
      <PageHeader
        title="My meeting room requests"
        description="Track the status of your booking requests."
        actions={
          <Button asChild>
            <Link href="/boardroom/book">
              <CalendarPlus /> New request
            </Link>
          </Button>
        }
      />
      <TabLinks
        active={status}
        tabs={[
          { value: "", label: "All", href: "/my-requests", count: all },
          ...["PENDING", "APPROVED", "REJECTED", "CANCELLED"].map((s) => ({ value: s, label: BOOKING_STATUS_LABEL[s], href: `/my-requests?status=${s}`, count: count[s] || 0 })),
        ]}
      />
      <Card>
        {rows.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No requests here"
            action={
              <Button asChild variant="outline" size="sm">
                <Link href="/boardroom/book">Book a meeting room</Link>
              </Button>
            }
          />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date & time</TableHead>
                  <TableHead>Meeting</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden md:table-cell">Details</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const date = dbDateToISO(r.date);
                  const upcoming = date >= today;
                  return (
                    <TableRow key={r.id} className={!upcoming ? "opacity-70" : undefined}>
                      <TableCell className="whitespace-nowrap">
                        <p className="font-medium">{formatDateOnly(date)}</p>
                        <p className="text-xs text-muted-foreground">{timeRangeLabel(r.startMinute, r.endMinute)}</p>
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{r.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {r.room.name} · {r.attendees} attendees · requested {formatDateTime(r.createdAt)}
                        </p>
                      </TableCell>
                      <TableCell>
                        <BookingStatusBadge status={r.status} />
                        {(r.rejectionReason || r.cancellationReason) && (
                          <p className="mt-1 max-w-[12rem] text-xs text-muted-foreground md:hidden">{r.rejectionReason || r.cancellationReason}</p>
                        )}
                      </TableCell>
                      <TableCell className="hidden max-w-sm text-sm text-muted-foreground md:table-cell">
                        {r.status === "REJECTED" && (r.rejectionReason ? `Reason: ${r.rejectionReason}` : "No reason given")}
                        {r.status === "CANCELLED" && (r.cancellationReason || "Cancelled")}
                        {r.status === "APPROVED" && "Confirmed. The room is reserved for you."}
                        {r.status === "PENDING" && "Waiting for admin approval."}
                      </TableCell>
                      <TableCell className="text-right">{r.status === "PENDING" && <WithdrawButton bookingId={r.id} title={r.title} />}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <Pagination page={page} total={total} basePath="/my-requests" params={{ status }} />
          </>
        )}
      </Card>
    </>
  );
}
