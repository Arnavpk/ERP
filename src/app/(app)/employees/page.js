import { UserPlus, Users } from "lucide-react";
import { can, isOfficeAdmin, requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { param } from "@/lib/utils";
import { formatDate, formatDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/common/page-header";
import { TabLinks } from "@/components/common/tab-links";
import { FilterBar } from "@/components/common/filter-bar";
import { EmptyState } from "@/components/common/empty-state";
import { ActiveBadge } from "@/components/common/status-badges";
import { Badge } from "@/components/ui/badge";
import { EmployeeFormDialog, EmployeeRowActions } from "@/components/employees/employee-dialogs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pagination, PAGE_SIZE, pageFromParams } from "@/components/common/pagination";
import Link from "next/link";
import { dbDateToISO } from "@/lib/dates";

export const metadata = { title: "Employees" };

function employeeProps(e) {
  const p = e.profile;
  return {
    id: e.id,
    name: e.name,
    email: e.email,
    department: e.department,
    phone: e.phone,
    isActive: e.isActive,
    roleIds: e.customRoles.map(({ role }) => role.id),
    profile: p && { employeeCode: p.employeeCode, designation: p.designation, alternatePhone: p.alternatePhone, emergencyContactName: p.emergencyContactName, emergencyContactPhone: p.emergencyContactPhone, address: p.address, dateOfJoining: p.dateOfJoining ? dbDateToISO(p.dateOfJoining) : "" },
  };
}

export default async function EmployeesPage({ searchParams }) {
  const user = await requirePermission("employees.view");
  const officeId = user.officeId;
  const sp = await searchParams;
  const tab = param(sp, "tab") === "inactive" ? "inactive" : "active";
  const q = param(sp, "q").trim();
  const roleFilter = Number(param(sp, "role")) || undefined;
  const page = pageFromParams(sp);

  const where = {
    officeId,
    isActive: tab === "active",
    ...(roleFilter ? { customRoles: { some: { roleId: roleFilter } } } : {}),
    ...(q
      ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { department: { contains: q, mode: "insensitive" } }, { profile: { employeeCode: { contains: q, mode: "insensitive" } } }, { profile: { designation: { contains: q, mode: "insensitive" } } }] }
      : {}),
  };
  const canAssignRoles = isOfficeAdmin(user) || can(user, "roles.manage");
  const canEdit = can(user, "employees.edit");
  const canDeactivate = can(user, "employees.deactivate");
  const [employees, total, activeCount, inactiveCount, roles] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ systemRole: "asc" }, { name: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        profile: true,
        _count: { select: { assetAssignments: { where: { returnedAt: null } } } },
        customRoles: { where: { role: { isActive: true } }, select: { role: { select: { id: true, name: true } } } },
      },
    }),
    prisma.user.count({ where }),
    prisma.user.count({ where: { officeId, isActive: true } }),
    prisma.user.count({ where: { officeId, isActive: false } }),
    prisma.customRole.findMany({ where: { officeId, isActive: true }, select: { id: true, name: true, description: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <>
      <PageHeader
        title="Employees"
        description={`People in ${user.office.name}: create logins, give them roles, reset passwords and deactivate leavers.`}
        actions={
          can(user, "employees.create") && <EmployeeFormDialog
            roles={roles}
            canAssignRoles={canAssignRoles}
            trigger={
              <Button>
                <UserPlus /> Add Employee
              </Button>
            }
          />
        }
      />
      <TabLinks
        active={tab}
        tabs={[
          { value: "active", label: "Active", href: "/employees", count: activeCount },
          { value: "inactive", label: "Deactivated", href: "/employees?tab=inactive", count: inactiveCount },
        ]}
      />
      <Card>
        <div className="border-b p-3">
          <FilterBar placeholder="Search name, email, department…" filters={[{ name: "role", label: "All roles", options: roles.map((r) => ({ value: String(r.id), label: r.name })) }]} />
        </div>
        {employees.length === 0 ? (
          <EmptyState icon={Users} title={q ? "No employees match your search" : tab === "active" ? "No employees yet" : "No deactivated employees"} description={tab === "active" && !q ? "Add employees so they can sign in." : undefined} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="hidden md:table-cell">Department</TableHead>
                <TableHead className="hidden xl:table-cell">WhatsApp / phone</TableHead>
                <TableHead className="hidden sm:table-cell">Assets held</TableHead>
                <TableHead className="hidden lg:table-cell">Last sign-in</TableHead>
                <TableHead className="hidden lg:table-cell">Added</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {employees.map((e) => (
                <TableRow key={e.id}>
                  <TableCell>
                    <Link href={`/employees/${e.id}`} className="font-medium hover:underline">{e.name}</Link>
                    <p className="text-xs text-muted-foreground">
                      {e.email}
                      {e.profile?.employeeCode ? ` · ${e.profile.employeeCode}` : ""}
                    </p>
                  </TableCell>
                  <TableCell>
                    {e.systemRole === "ADMIN" ? (
                      <Badge variant="info">Office Admin</Badge>
                    ) : e.customRoles.length ? (
                      <div className="flex flex-wrap gap-1">
                        {e.customRoles.map(({ role }) => (
                          <Badge key={role.id} variant="neutral">{role.name}</Badge>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-amber-700">No role</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">
                    {e.department || "—"}
                    {e.profile?.designation && <span className="block text-xs">{e.profile.designation}</span>}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground xl:table-cell">{e.phone || <span className="text-amber-700">Not set</span>}</TableCell>
                  <TableCell className="hidden tabular-nums sm:table-cell">{e._count.assetAssignments}</TableCell>
                  <TableCell className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">{e.lastLoginAt ? formatDateTime(e.lastLoginAt) : "Never"}</TableCell>
                  <TableCell className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">{formatDate(e.createdAt)}</TableCell>
                  <TableCell>
                    <ActiveBadge active={e.isActive} inactiveLabel="Deactivated" />
                  </TableCell>
                  <TableCell className="text-right">
                    {e.id === user.id || e.systemRole !== "USER" ? (
                      <span className="text-xs text-muted-foreground">{e.id === user.id ? "You" : "Admin"}</span>
                    ) : canEdit || canDeactivate ? (
                      <EmployeeRowActions
                        employee={employeeProps(e)}
                        roles={roles}
                        canAssignRoles={canAssignRoles}
                        canEdit={canEdit}
                        canDeactivate={canDeactivate}
                      />
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Pagination page={page} total={total} basePath="/employees" params={{ tab: tab === "inactive" ? "inactive" : "", q, role: roleFilter }} />
      </Card>
    </>
  );
}
