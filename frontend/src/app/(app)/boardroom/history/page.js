import { getCurrentUser } from "@/lib/auth";
import { getView } from "@/lib/api";
import { History, MeetingRoomsShell } from "@/components/boardroom/admin-views";

export const metadata = { title: "Booking history" };

export default async function BookingHistoryPage({ searchParams }) {
  const sp = await searchParams;
  const data = await getView("/boardroom/history", sp);
  const user = await getCurrentUser();
  return (
    <MeetingRoomsShell user={user} active="history" sp={sp} rooms={data.rooms} pendingCount={data.pendingCount}>
      {(rooms) => <History user={user} rooms={rooms} sp={sp} page={data.page} rows={data.rows} total={data.total} />}
    </MeetingRoomsShell>
  );
}
