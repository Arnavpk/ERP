import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getView } from "@/lib/api";
import { MeetingRoomsShell, PendingRequests } from "@/components/boardroom/admin-views";

export const metadata = { title: "Booking requests" };

export default async function BookingRequestsPage({ searchParams }) {
  const sp = await searchParams;
  const data = await getView("/boardroom", sp);
  const user = await getCurrentUser();
  // Old tab links (?tab=calendar|all|availability) keep working.
  const tab = sp?.tab;
  if (tab === "calendar") redirect("/boardroom/availability");
  if (tab === "all") redirect("/boardroom/history");
  if (tab === "availability") redirect("/meeting-rooms");
  return (
    <MeetingRoomsShell user={user} active="requests" sp={sp} rooms={data.rooms} pendingCount={data.pendingCount}>
      {(rooms) => <PendingRequests user={user} rooms={rooms} sp={sp} pending={data.pending} approved={data.approved} />}
    </MeetingRoomsShell>
  );
}
