import { requirePermission } from "@/lib/auth";
import { Availability, MeetingRoomsShell } from "@/components/boardroom/admin-views";

export const metadata = { title: "Room availability" };

export default async function RoomAvailabilityPage({ searchParams }) {
  const user = await requirePermission("meeting_rooms.approve", "meeting_rooms.manage");
  const sp = await searchParams;
  return (
    <MeetingRoomsShell user={user} active="availability" sp={sp}>
      {(rooms) => <Availability user={user} rooms={rooms} sp={sp} />}
    </MeetingRoomsShell>
  );
}
