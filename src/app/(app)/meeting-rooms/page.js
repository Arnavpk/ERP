import { DoorOpen } from "lucide-react";
import { requireOfficeAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { timeRangeLabel } from "@/lib/dates";
import { WEEKDAYS } from "@/lib/constants";
import { getAmenities, getRooms, serializeRoom } from "@/lib/boardroom";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { ActiveBadge } from "@/components/common/status-badges";
import { AmenityRowActions, NewAmenityDialog, NewRoomDialog, RoomRowActions } from "@/components/meeting-rooms/room-dialogs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Room configuration" };

export default async function MeetingRoomsPage() {
  const user = await requireOfficeAdmin();
  const [rooms, amenities, upcoming] = await Promise.all([
    getRooms(user.officeId),
    getAmenities(user.officeId, { activeOnly: false }),
    prisma.meetingRoomBooking.groupBy({ by: ["roomId"], where: { officeId: user.officeId, status: { in: ["APPROVED", "PENDING"] }, date: { gte: new Date(new Date().toISOString().slice(0, 10)) } }, _count: { _all: true } }),
  ]);
  const upcomingBy = Object.fromEntries(upcoming.map((u) => [u.roomId, u._count._all]));
  const activeAmenities = amenities.filter((a) => a.isActive).map((a) => ({ id: a.id, name: a.name }));
  const days = (list) => (list.length === 7 ? "Every day" : WEEKDAYS.filter((d) => list.includes(d.value)).map((d) => d.short).join(", "));

  return (
    <>
      <PageHeader title="Room configuration" description="The office's meeting rooms, their capacity and facilities. Bookings are recommended the smallest room that fits." actions={<NewRoomDialog amenities={activeAmenities} />} />
      <Card className="mb-6">
        {rooms.length === 0 ? (
          <EmptyState icon={DoorOpen} title="No meeting rooms yet" description="Add the rooms people can book." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Room</TableHead>
                <TableHead className="text-right">Seats</TableHead>
                <TableHead>Facilities</TableHead>
                <TableHead className="hidden lg:table-cell">Hours</TableHead>
                <TableHead className="hidden text-right md:table-cell">Upcoming</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rooms.map((r) => {
                const room = serializeRoom(r);
                return (
                  <TableRow key={room.id}>
                    <TableCell>
                      <span className="font-medium">{room.name}</span>
                      {room.location && <span className="block text-xs text-muted-foreground">{room.location}</span>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{room.capacity}</TableCell>
                    <TableCell>
                      <div className="flex max-w-sm flex-wrap gap-1">
                        {room.amenities.length ? room.amenities.map((a) => <Badge key={a.id} variant="outline">{a.name}</Badge>) : <span className="text-muted-foreground">—</span>}
                      </div>
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                      {timeRangeLabel(room.openMinute, room.closeMinute)}
                      <span className="block text-xs">{days(room.workingDays)}</span>
                    </TableCell>
                    <TableCell className="hidden text-right tabular-nums md:table-cell">{upcomingBy[room.id] || 0}</TableCell>
                    <TableCell>
                      <ActiveBadge active={room.isActive} activeLabel="Accepting" inactiveLabel="Not accepting" />
                    </TableCell>
                    <TableCell className="text-right">
                      <RoomRowActions room={room} amenities={activeAmenities} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">Facilities</CardTitle>
            <CardDescription>Live screen, whiteboard, projector and anything else rooms can have.</CardDescription>
          </div>
          <NewAmenityDialog />
        </CardHeader>
        <CardContent>
          {amenities.length === 0 ? (
            <p className="text-sm text-muted-foreground">No facilities yet.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {amenities.map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                  <span className={a.isActive ? "font-medium" : "text-muted-foreground line-through"}>{a.name}</span>
                  <AmenityRowActions amenity={{ id: a.id, name: a.name, sortOrder: a.sortOrder, isActive: a.isActive }} />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
