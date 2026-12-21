import Link from "next/link";
import { UserCog, UserPlus } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { param } from "@/lib/utils";
import { formatDate, formatDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { FilterBar } from "@/components/common/filter-bar";
import { ActiveBadge } from "@/components/common/status-badges";
import { Pagination, PAGE_SIZE, pageFromParams } from "@/components/common/pagination";
import { AdminRowActions } from "@/components/organization/dialogs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Admin management" };

export default async function AdminsPage({ searchParams }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const q = param(sp, "q").trim();
  const status = param(sp, "status");
  const assigned = param(sp, "assigned");
  const page = pageFromParams(sp);
  const where = {
    systemRole: "ADMIN",
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } : {}),
    ...(status ? { isActive: status === "active" } : {}),
    ...(assigned === "yes" ? { adminAssignments: { some: { isActive: true } } } : assigned === "no" ? { adminAssignments: { none: { isActive: true } } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { name: "asc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        adminAssignments: { where: { isActive: true }, select: { office: { select: { name: true, location: { select: { name: true, brand: { select: { name: true } } } } } } } },
      },
    }),
    prisma.user.count({ where }),
  ]);

  return (
    <>
      <PageHeader
        title="Admin management"
        description="Office Admin accounts. Only the Super Admin can create Admins; each one manages a single office."
        actions={
          <Button asChild>
            <Link href="/global/admin-assignments">
              <UserPlus /> New Admin
            </Link>
          </Button>
        }
      />
      <Card>
        <div className="border-b p-3">
          <FilterBar
            placeholder="Search name or email…"
            filters={[
              { name: "assigned", label: "Assigned or not", options: [{ value: "yes", label: "Assigned to an office" }, { value: "no", label: "Not assigned" }] },
              { name: "status", label: "All statuses", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
            ]}
          />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={UserCog} title="No Admins match" description="Create an Admin while assigning them to an office." />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Admin</TableHead>
                  <TableHead>Office</TableHead>
                  <TableHead className="hidden md:table-cell">Last sign-in</TableHead>
                  <TableHead className="hidden lg:table-cell">Created</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((u) => {
                  const office = u.adminAssignments[0]?.office;
                  return (
                    <TableRow key={u.id}>
                      <TableCell>
                        <p className="font-medium">{u.name}</p>
                        <p className="text-xs text-muted-foreground">{u.email}{u.phone ? ` · ${u.phone}` : ""}</p>
                      </TableCell>
                      <TableCell className="text-sm">
                        {office ? (
                          <>
                            <span className="font-medium">{office.name}</span>
                            {office.location && <span className="block text-xs text-muted-foreground">{office.location.brand.name} · {office.location.name}</span>}
                          </>
                        ) : (
                          <span className="text-amber-700">Not assigned (can&apos;t sign in)</span>
                        )}
                      </TableCell>
                      <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground md:table-cell">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "Never"}</TableCell>
                      <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground lg:table-cell">{formatDate(u.createdAt)}</TableCell>
                      <TableCell><ActiveBadge active={u.isActive} /></TableCell>
                      <TableCell className="text-right">
                        <AdminRowActions admin={{ id: u.id, name: u.name, email: u.email, phone: u.phone, isActive: u.isActive, officeName: office?.name ?? null }} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <Pagination page={page} total={total} basePath="/admins" params={{ q, status, assigned }} />
          </>
        )}
      </Card>
    </>
  );
}
