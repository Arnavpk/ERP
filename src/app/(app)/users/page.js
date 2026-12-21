import { Users } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { param } from "@/lib/utils";
import { formatDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { FilterBar } from "@/components/common/filter-bar";
import { ActiveBadge } from "@/components/common/status-badges";
import { Pagination, PAGE_SIZE, pageFromParams } from "@/components/common/pagination";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "All users" };

/** Super Admin: read-only directory of every person across brands, locations and offices. */
export default async function UsersPage({ searchParams }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const q = param(sp, "q").trim();
  const brandId = Number(param(sp, "brand")) || undefined;
  const officeId = Number(param(sp, "office")) || undefined;
  const kind = ["ADMIN", "USER", "SUPER_ADMIN"].includes(param(sp, "kind")) ? param(sp, "kind") : "";
  const status = param(sp, "status");
  const page = pageFromParams(sp);
  const where = {
    ...(officeId ? { officeId } : brandId ? { office: { location: { brandId } } } : {}),
    ...(kind ? { systemRole: kind } : {}),
    ...(status ? { isActive: status === "active" } : {}),
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { profile: { employeeCode: { contains: q, mode: "insensitive" } } }] } : {}),
  };
  const [rows, total, brands, offices] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ name: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        systemRole: true,
        isActive: true,
        department: true,
        lastLoginAt: true,
        profile: { select: { designation: true, employeeCode: true } },
        office: { select: { name: true, location: { select: { name: true, brand: { select: { name: true } } } } } },
        customRoles: { where: { role: { isActive: true } }, select: { role: { select: { name: true } } } },
      },
    }),
    prisma.user.count({ where }),
    prisma.brand.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.office.findMany({ where: brandId ? { location: { brandId } } : {}, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <>
      <PageHeader title="All users" description="Everyone in the organization. People are managed by their office's Admin; Admins under Admin management." />
      <Card>
        <div className="border-b p-3">
          <FilterBar
            placeholder="Search name, email or code…"
            filters={[
              { name: "brand", label: "All brands", options: brands.map((b) => ({ value: String(b.id), label: b.name })) },
              { name: "office", label: "All offices", options: offices.map((o) => ({ value: String(o.id), label: o.name })) },
              { name: "kind", label: "Everyone", options: [{ value: "ADMIN", label: "Office Admins" }, { value: "USER", label: "Employees" }, { value: "SUPER_ADMIN", label: "Super Admins" }] },
              { name: "status", label: "All statuses", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
            ]}
          />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={Users} title="No users match" />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Brand · Location · Office</TableHead>
                  <TableHead>Access</TableHead>
                  <TableHead className="hidden lg:table-cell">Last sign-in</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>
                      <p className="font-medium">{u.name}</p>
                      <p className="text-xs text-muted-foreground">{[u.email, u.profile?.employeeCode, u.profile?.designation || u.department].filter(Boolean).join(" · ")}</p>
                    </TableCell>
                    <TableCell className="text-sm">{u.office ? [u.office.location?.brand.name, u.office.location?.name, u.office.name].filter(Boolean).join(" · ") : <span className="text-muted-foreground">Organization</span>}</TableCell>
                    <TableCell>
                      {u.systemRole === "SUPER_ADMIN" ? (
                        <Badge variant="info">Super Admin</Badge>
                      ) : u.systemRole === "ADMIN" ? (
                        <Badge variant="info">Office Admin</Badge>
                      ) : u.customRoles.length ? (
                        <span className="text-sm">{u.customRoles.map((c) => c.role.name).join(", ")}</span>
                      ) : (
                        <span className="text-xs text-amber-700">No role</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground lg:table-cell">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "Never"}</TableCell>
                    <TableCell><ActiveBadge active={u.isActive} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination page={page} total={total} basePath="/users" params={{ q, brand: brandId, office: officeId, kind, status }} />
          </>
        )}
      </Card>
    </>
  );
}
