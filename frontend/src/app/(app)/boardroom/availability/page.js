import { getCurrentUser } from "@/lib/auth";
import { getView } from "@/lib/api";
import { Availability, MeetingRoomsShell } from "@/components/boardroom/admin-views";

export const metadata = { title: "Room availability" };

export default async function RoomAvailabilityPage({ searchParams }) {
  const sp = await searchParams;
  const data = await getView("/boardroom/availability", sp);
  const user = await getCurrentUser();
  return (
    <MeetingRoomsShell user={user} active="availability" sp={sp} rooms={data.rooms} pendingCount={data.pendingCount}>
      {(rooms) => <Availability user={user} rooms={rooms} sp={sp} bookings={data.bookings} />}
    </MeetingRoomsShell>
  );
}
