import { Check } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { PERMISSION_MODULES, permissionKey } from "@/lib/permissions.mjs";
import { loadRoles } from "@/lib/role-queries";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { RolesTabs } from "@/components/roles/roles-tabs";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Permission overview" };

/** Read-only matrix: which role grants which permission. Edit roles on the Roles tab. */
export default async function PermissionMatrixPage() {
  const user = await requirePermission("roles.view", "roles.manage");
  const { roles } = await loadRoles(user);
  const active = roles.filter((r) => r.isActive);

  return (
    <>
      <PageHeader title="Roles & permissions" description="Who can do what in your office. The office Admin always has every permission." />
      <RolesTabs active="matrix" />
      <Card className="overflow-x-auto">
        {active.length === 0 ? (
          <EmptyState title="No active roles" description="Create a role on the Roles tab." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="sticky left-0 bg-card">Permission</TableHead>
                {active.map((r) => (
                  <TableHead key={r.id} className="text-center whitespace-nowrap">{r.name}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {PERMISSION_MODULES.map((m) => [
                <TableRow key={m.module} className="bg-muted/40 hover:bg-muted/40">
                  <TableCell colSpan={active.length + 1} className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{m.label}</TableCell>
                </TableRow>,
                ...m.actions.filter((a) => !a.retired).map((a) => {
                  const key = permissionKey(m.module, a.action);
                  return (
                    <TableRow key={key}>
                      <TableCell className="sticky left-0 bg-card text-sm">{a.label}</TableCell>
                      {active.map((r) => (
                        <TableCell key={r.id} className="text-center">
                          {r.permissions.includes(key) ? <Check className="mx-auto size-4 text-emerald-600" aria-label="Yes" /> : <span className="text-muted-foreground/40">·</span>}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                }),
              ])}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
