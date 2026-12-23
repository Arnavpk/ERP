import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { accessLabel, can, getCurrentUser, hydrateAccess, isOfficeAdmin } from "@/lib/auth";
import { getView } from "@/lib/api";
import { fmtQty } from "@/lib/utils";
import { dbDateToISO, formatDate, formatDateOnly, formatDateTime, timeRangeLabel } from "@/lib/dates";
import { PERMISSION_MODULES } from "@/lib/permissions.mjs";
import { PageHeader } from "@/components/common/page-header";
import { ActiveBadge, BookingStatusBadge, ConditionBadge } from "@/components/common/status-badges";
import { EmployeeRowActions } from "@/components/employees/employee-dialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Employee" };

function Rows({ rows }) {
  return (
    <dl className="grid gap-2.5">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 border-b pb-2 text-sm last:border-0">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="text-right font-medium">{v || <span className="font-normal text-muted-foreground">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function EmployeePage({ params }) {
  const { id } = await params;
  const data = await getView(`/employees/${id}`);
  const viewer = await getCurrentUser();
  const { e, assets, usage, bookings, roles } = data;
  const access = hydrateAccess(data.access);
  const p = e.profile || {};
  const manageable = e.systemRole === "USER" && e.id !== viewer.id && (can(viewer, "employees.edit") || can(viewer, "employees.deactivate"));

  return (
    <>
      <Button variant="ghost" size="sm" asChild className="mb-2 -ml-2">
        <Link href="/employees">
          <ArrowLeft /> Employees
        </Link>
      </Button>
      <PageHeader
        title={e.name}
        description={[p.designation, e.department, e.email].filter(Boolean).join(" · ")}
        actions={
          manageable && (
            <EmployeeRowActions
              employee={{
                id: e.id,
                name: e.name,
                email: e.email,
                department: e.department,
                phone: e.phone,
                isActive: e.isActive,
                roleIds: e.customRoles.map(({ role }) => role.id),
                profile: { ...p, dateOfJoining: p.dateOfJoining ? dbDateToISO(p.dateOfJoining) : "" },
              }}
              roles={roles}
              canAssignRoles={isOfficeAdmin(viewer) || can(viewer, "roles.manage")}
              canEdit={can(viewer, "employees.edit")}
              canDeactivate={can(viewer, "employees.deactivate")}
              canDelete={isOfficeAdmin(viewer)}
              afterDeleteHref="/employees"
            />
          )
        }
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
          </CardHeader>
          <CardContent>
            <Rows
              rows={[
                ["Status", <ActiveBadge key="s" active={e.isActive} inactiveLabel="Deactivated" />],
                ["Employee code", p.employeeCode],
                ["Office", [e.office?.location?.brand.name, e.office?.location?.name, e.office?.name].filter(Boolean).join(" · ")],
                ["Joined", p.dateOfJoining ? formatDateOnly(p.dateOfJoining) : null],
                ["Account created", formatDate(e.createdAt)],
                ["Last sign-in", e.lastLoginAt ? formatDateTime(e.lastLoginAt) : "Never"],
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Contact</CardTitle>
          </CardHeader>
          <CardContent>
            <Rows
              rows={[
                ["Email", e.email],
                ["WhatsApp / phone", e.phone],
                ["Alternate phone", p.alternatePhone],
                ["Address", p.address],
                ["Emergency contact", [p.emergencyContactName, p.emergencyContactPhone].filter(Boolean).join(" · ")],
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Access</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <p className="text-sm font-medium">{accessLabel(access)}</p>
            {e.systemRole === "USER" && (
              <div className="flex flex-wrap gap-1">
                {PERMISSION_MODULES.map((m) => {
                  const n = [...access.permissions].filter((k) => k.startsWith(`${m.module}.`)).length;
                  return n ? <Badge key={m.module} variant="neutral">{m.label} {n}/{m.actions.length}</Badge> : null;
                })}
                {access.permissions.size === 0 && <span className="text-xs text-amber-700">No permissions yet: give this person a role.</span>}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Assets</CardTitle>
          </CardHeader>
          <CardContent>
            {assets.length === 0 ? (
              <p className="text-sm text-muted-foreground">No assets assigned.</p>
            ) : (
              <ul className="divide-y">
                {assets.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span>
                      {can(viewer, "assets.view", { categoryId: a.asset.categoryId }) ? <Link href={`/assets/${a.assetId}`} className="font-medium hover:underline">{a.asset.name}</Link> : <span className="font-medium">{a.asset.name}</span>}
                      <span className="block text-xs text-muted-foreground">
                        {a.asset.assetTag} · {a.asset.category.name} · {formatDateOnly(a.assignedAt)}
                        {a.returnedAt ? ` → ${formatDateOnly(a.returnedAt)}` : ""}
                      </span>
                    </span>
                    {a.returnedAt ? <span className="text-xs text-muted-foreground">Returned</span> : <ConditionBadge condition={a.conditionAtAssignment} />}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Inventory</p>
              {usage.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing recorded.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {usage.map((t) => (
                    <li key={t.id} className="flex justify-between gap-3 py-1.5">
                      <span>{t.item.name}</span>
                      <span className="text-muted-foreground">
                        {fmtQty(t.quantity)} {t.item.unit} · {formatDateTime(t.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Meeting room bookings</p>
              {bookings.length === 0 ? (
                <p className="text-sm text-muted-foreground">No bookings.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {bookings.map((b) => (
                    <li key={b.id} className="flex items-center justify-between gap-3 py-1.5">
                      <span>
                        {b.title}
                        <span className="block text-xs text-muted-foreground">
                          {formatDateOnly(b.date)}, {timeRangeLabel(b.startMinute, b.endMinute)}
                        </span>
                      </span>
                      <BookingStatusBadge status={b.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
