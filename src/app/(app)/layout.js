import { accessLabel, can, categoryScope, requireUser } from "@/lib/auth";
import { buildNavigation } from "@/lib/navigation";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/layout/app-shell";

export default async function AppLayout({ children }) {
  const user = await requireUser();
  const badges = {};
  if (can(user, "meeting_rooms.approve")) {
    badges["/boardroom"] = await prisma.meetingRoomBooking.count({ where: { officeId: user.officeId, status: "PENDING", type: "MEETING" } });
  }
  if (can(user, "inventory.issue")) {
    const scope = categoryScope(user, ["inventory.issue"]);
    badges["/inventory/requests"] = await prisma.inventoryRequest.count({ where: { officeId: user.officeId, status: { in: ["PENDING", "APPROVED", "PARTIALLY_ISSUED"] }, items: { some: { item: scope } } } });
  }
  const office = user.office;
  const scopeLabel = office
    ? [office.location?.brand.name, office.location?.name, office.name].filter(Boolean).join(" · ")
    : "All brands & offices";

  return (
    <AppShell
      user={{ name: user.name, email: user.email, accessLabel: accessLabel(user), officeName: office?.name || null, scopeLabel }}
      nav={buildNavigation(user)}
      badges={badges}
    >
      {children}
    </AppShell>
  );
}
