import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { MeetingRoomsShell, PendingRequests } from "@/components/boardroom/admin-views";

export const metadata = { title: "Booking requests" };

export default async function BookingRequestsPage({ searchParams }) {
  const user = await requirePermission("meeting_rooms.approve", "meeting_rooms.manage");
  const sp = await searchParams;
  // Old tab links (?tab=calendar|all|availability) keep working.
  const tab = sp?.tab;
  if (tab === "calendar") redirect("/boardroom/availability");
  if (tab === "all") redirect("/boardroom/history");
  if (tab === "availability") redirect("/meeting-rooms");
  return (
    <MeetingRoomsShell user={user} active="requests" sp={sp}>
      {(rooms) => <PendingRequests user={user} rooms={rooms} sp={sp} />}
    </MeetingRoomsShell>
  );
}
