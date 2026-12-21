import { requirePermission } from "@/lib/auth";
import { History, MeetingRoomsShell } from "@/components/boardroom/admin-views";

export const metadata = { title: "Booking history" };

export default async function BookingHistoryPage({ searchParams }) {
  const user = await requirePermission("meeting_rooms.approve", "meeting_rooms.manage");
  const sp = await searchParams;
  return (
    <MeetingRoomsShell user={user} active="history" sp={sp}>
      {(rooms) => <History user={user} rooms={rooms} sp={sp} />}
    </MeetingRoomsShell>
  );
}
