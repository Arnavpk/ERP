import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { PERMISSION_MODULES } from "@/lib/permissions.mjs";
import { loadRoles } from "@/lib/role-queries";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { ActiveBadge } from "@/components/common/status-badges";
import { RolesTabs } from "@/components/roles/roles-tabs";
import { NewRoleDialog, RoleRowActions } from "@/components/roles/role-dialogs";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Roles" };

export default async function RolesPage() {
  const user = await requirePermission("roles.view", "roles.manage");
  const { roles, categories, canManage, grantable } = await loadRoles(user);
  const catName = (list, id) => list.find((c) => c.id === id)?.name;

  return (
    <>
      <PageHeader
        title="Roles & permissions"
        description={`Roles for ${user.office.name}. People get the combined permissions of their roles; assign roles under Employees.`}
        actions={canManage && <NewRoleDialog categories={categories} grantable={grantable} />}
      />
      <RolesTabs active="roles" />
      <Card>
        {roles.length === 0 ? (
          <EmptyState icon={ShieldCheck} title="No roles yet" description="Create roles such as Employee, Driver, Office Boy or IT Support, then assign them to people." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Role</TableHead>
                <TableHead>Permissions</TableHead>
                <TableHead className="hidden lg:table-cell">Category limits</TableHead>
                <TableHead>People</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.map((r) => {
                const limits = [
                  ...r.inventoryCategoryIds.map((id) => catName(categories.inventory, id)),
                  ...r.assetCategoryIds.map((id) => catName(categories.asset, id)),
                ].filter(Boolean);
                return (
                  <TableRow key={r.id}>
                    <TableCell>
                      <p className="font-medium">{r.name}</p>
                      {r.description && <p className="max-w-xs truncate text-xs text-muted-foreground">{r.description}</p>}
                    </TableCell>
                    <TableCell>
                      <div className="flex max-w-md flex-wrap gap-1">
                        {PERMISSION_MODULES.map((m) => {
                          const n = r.permissions.filter((k) => k.startsWith(`${m.module}.`)).length;
                          return n ? <Badge key={m.module} variant="neutral">{m.label} {n}/{m.actions.length}</Badge> : null;
                        })}
                        {!r.permissions.length && <span className="text-xs text-muted-foreground">None</span>}
                      </div>
                    </TableCell>
                    <TableCell className="hidden text-xs text-muted-foreground lg:table-cell">{limits.length ? limits.join(", ") : "All categories"}</TableCell>
                    <TableCell>
                      <Link href={`/employees?role=${r.id}`} className="tabular-nums hover:underline">{r.userCount}</Link>
                    </TableCell>
                    <TableCell><ActiveBadge active={r.isActive} /></TableCell>
                    <TableCell className="text-right">
                      <RoleRowActions role={r} categories={categories} grantable={grantable} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
