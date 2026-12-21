import { UserCheck } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { param } from "@/lib/utils";
import { formatDate } from "@/lib/dates";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { FilterBar } from "@/components/common/filter-bar";
import { ActiveBadge } from "@/components/common/status-badges";
import { Pagination, PAGE_SIZE, pageFromParams } from "@/components/common/pagination";
import { GlobalTabs } from "@/components/organization/global-tabs";
import { AssignmentForm } from "@/components/organization/assignment-form";
import { EndAssignmentButton } from "@/components/organization/dialogs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Admin assignments" };

export default async function AdminAssignmentsPage({ searchParams }) {
  const sp = await searchParams;
  await requireSuperAdmin();
  const q = param(sp, "q").trim();
  const show = param(sp, "show") === "all" ? "all" : param(sp, "show") === "ended" ? "ended" : "";
  const brandId = Number(param(sp, "brand")) || undefined;
  const page = pageFromParams(sp);

  // Only fully active brand → location → office chains can receive an assignment.
  const [brands, freeAdmins, allBrands] = await Promise.all([
    prisma.brand.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        locations: {
          where: { isActive: true },
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            offices: { where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, adminAssignments: { where: { isActive: true }, select: { user: { select: { name: true } } } } } },
          },
        },
      },
    }),
    prisma.user.findMany({ where: { systemRole: "ADMIN", isActive: true, adminAssignments: { none: { isActive: true } } }, select: { id: true, name: true, email: true }, orderBy: { name: "asc" } }),
    prisma.brand.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const tree = brands
    .map((b) => ({ ...b, locations: b.locations.map((l) => ({ ...l, offices: l.offices.map((o) => ({ id: o.id, name: o.name, admin: o.adminAssignments[0]?.user.name ?? null })) })).filter((l) => l.offices.length) }))
    .filter((b) => b.locations.length);

  const where = {
    ...(show === "" ? { isActive: true } : show === "ended" ? { isActive: false } : {}),
    ...(brandId ? { office: { location: { brandId } } } : {}),
    ...(q ? { OR: [{ user: { name: { contains: q, mode: "insensitive" } } }, { user: { email: { contains: q, mode: "insensitive" } } }, { office: { name: { contains: q, mode: "insensitive" } } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.adminAssignment.findMany({
      where,
      orderBy: [{ isActive: "desc" }, { assignedAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        user: { select: { name: true, email: true } },
        assignedBy: { select: { name: true } },
        endedBy: { select: { name: true } },
        office: { select: { name: true, location: { select: { name: true, brand: { select: { name: true } } } } } },
      },
    }),
    prisma.adminAssignment.count({ where }),
  ]);
  const defaultAdminId = freeAdmins.some((a) => a.id === Number(param(sp, "admin"))) ? Number(param(sp, "admin")) : undefined;

  return (
    <>
      <PageHeader title="Global settings" description="Give each office its one Admin." />
      <GlobalTabs active="assignments" />
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Assign an Admin</CardTitle>
          <CardDescription>Pick the brand, location and office, then an existing Admin without an office or a new Admin account.</CardDescription>
        </CardHeader>
        <CardContent>
          <AssignmentForm tree={tree} freeAdmins={freeAdmins} defaultOfficeId={Number(param(sp, "office")) || undefined} defaultAdminId={defaultAdminId} />
        </CardContent>
      </Card>

      <Card>
        <div className="border-b p-3">
          <FilterBar
            placeholder="Search Admin or office…"
            filters={[
              { name: "show", label: "Current assignments", options: [{ value: "ended", label: "Ended assignments" }, { value: "all", label: "All, including history" }] },
              { name: "brand", label: "All brands", options: allBrands.map((b) => ({ value: String(b.id), label: b.name })) },
            ]}
          />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={UserCheck} title="No assignments" description="Assignments you make appear here." />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Admin</TableHead>
                  <TableHead>Brand · Location · Office</TableHead>
                  <TableHead className="hidden md:table-cell">Assigned</TableHead>
                  <TableHead className="hidden lg:table-cell">Ended</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <p className="font-medium">{a.user.name}</p>
                      <p className="text-xs text-muted-foreground">{a.user.email}</p>
                    </TableCell>
                    <TableCell className="text-sm">
                      {a.office.location ? `${a.office.location.brand.name} · ${a.office.location.name} · ` : ""}
                      <span className="font-medium">{a.office.name}</span>
                      {a.note && <p className="text-xs text-muted-foreground">{a.note}</p>}
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground md:table-cell">
                      {formatDate(a.assignedAt)}
                      {a.assignedBy && <span className="block text-xs">by {a.assignedBy.name}</span>}
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground lg:table-cell">
                      {a.endedAt ? formatDate(a.endedAt) : "—"}
                      {a.endedBy && <span className="block text-xs">by {a.endedBy.name}</span>}
                    </TableCell>
                    <TableCell><ActiveBadge active={a.isActive} activeLabel="Current" inactiveLabel="Ended" /></TableCell>
                    <TableCell className="text-right">{a.isActive && <EndAssignmentButton assignment={{ id: a.id, adminName: a.user.name, officeName: a.office.name }} />}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination page={page} total={total} basePath="/global/admin-assignments" params={{ q, show, brand: brandId }} />
          </>
        )}
      </Card>
    </>
  );
}
