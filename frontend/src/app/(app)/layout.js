import { accessLabel, requireUser } from "@/lib/auth";
import { buildNavigation } from "@/lib/navigation";
import { getView } from "@/lib/api";
import { AppShell } from "@/components/layout/app-shell";

export default async function AppLayout({ children }) {
  const user = await requireUser();
  const { badges } = await getView("/layout");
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
