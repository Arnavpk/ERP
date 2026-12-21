import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  Laptop,
  Package,
  PackageCheck,
  PackagePlus,
  PackageX,
  Plus,
  ShieldAlert,
  UserCheck,
  Plane,
  Building,
  Building2,
  MapPin,
  Users,
  Tags,
  BarChart3,
  ScrollText,
} from "lucide-react";
import { can, canAny, isOfficeAdmin, isSuperAdmin, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { fmtQty, param } from "@/lib/utils";
import { dbDateToISO, formatDateOnly, formatDateTime, isoToDbDate, timeRangeLabel, todayISO } from "@/lib/dates";
import { getInventoryCategories, serializeItem, stockWhere } from "@/lib/inventory-queries";
import { getAssetCategories } from "@/lib/asset-queries";
import { isPastSlot } from "@/lib/boardroom";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { EmptyState } from "@/components/common/empty-state";
import { BookingStatusBadge, StockBadge, TransactionBadge } from "@/components/common/status-badges";
import { ItemFormDialog } from "@/components/inventory/item-form-dialog";
import { StockDialog } from "@/components/inventory/stock-dialog";
import { AssetFormDialog } from "@/components/assets/asset-form-dialog";
import { ReviewActions } from "@/components/boardroom/review-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }) {
  const user = await requireUser();
  const sp = await searchParams;
  const banner =
    param(sp, "denied") === "1" ? (
      <Alert variant="warning" className="mb-4">
        <ShieldAlert />
        <span>You don’t have access to that page. Ask your admin if you need it.</span>
      </Alert>
    ) : param(sp, "welcome") === "1" ? (
      <Alert variant="success" className="mb-4">
        <CheckCircle2 />
        <span>{isSuperAdmin(user) ? "Setup complete. Next: create your offices and assign an Admin to each one." : "Welcome! Next: add your employees under Employees, then review inventory and assets."}</span>
      </Alert>
    ) : null;

  return (
    <>
      {banner}
      {isSuperAdmin(user) ? <SuperAdminDashboard /> : isOfficeAdmin(user) ? <AdminDashboard user={user} /> : <EmployeeDashboard user={user} />}
    </>
  );
}

function SectionCard({ title, href, linkLabel = "View all", children, className }) {
  return (
    <Card className={className}>
      <CardHeader className="flex-row items-center pb-3">
        <CardTitle>{title}</CardTitle>
        {href && (
          <CardAction>
            <Link href={href} className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
              {linkLabel} <ArrowRight className="size-3" />
            </Link>
          </CardAction>
        )}
      </CardHeader>
      <div className="px-5 pb-4">{children}</div>
    </Card>
  );
}

function ListRow({ primary, secondary, right }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{primary}</p>
        {secondary && <p className="truncate text-xs text-muted-foreground">{secondary}</p>}
      </div>
      {right && <div className="shrink-0 text-right text-sm">{right}</div>}
    </li>
  );
}

// ─────────────────────────── Super Admin ───────────────────────────

async function SuperAdminDashboard() {
  const [brands, locations, offices, admins, users, unassigned, unmapped, recent] = await Promise.all([
    prisma.brand.count({ where: { isActive: true } }),
    prisma.location.count({ where: { isActive: true } }),
    prisma.office.count({ where: { isActive: true } }),
    prisma.adminAssignment.count({ where: { isActive: true } }),
    prisma.user.count({ where: { isActive: true, systemRole: { not: "SUPER_ADMIN" } } }),
    prisma.office.findMany({
      where: { isActive: true, adminAssignments: { none: { isActive: true } } },
      select: { id: true, name: true, location: { select: { name: true, brand: { select: { name: true } } } } },
      orderBy: { name: "asc" },
      take: 8,
    }),
    prisma.office.count({ where: { locationId: null } }),
    prisma.auditLog.findMany({ include: { user: { select: { name: true } }, office: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 8 }),
  ]);

  return (
    <>
      <PageHeader title="Organization overview" description="All brands, locations and offices." />
      {unmapped > 0 && (
        <Alert variant="warning" className="mb-4">
          <AlertTriangle />
          <span>
            {unmapped} office{unmapped === 1 ? " is" : "s are"} not linked to a brand and location yet. Run <code className="rounded bg-muted px-1 text-xs">npm run db:backfill-legacy</code> on the server.
          </span>
        </Alert>
      )}
      <div className="mb-6 flex flex-wrap gap-2">
        <Button asChild>
          <Link href="/global/brands">
            <Building /> Global settings
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/global/admin-assignments">
            <UserCheck /> Assign Admins
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/reports">
            <BarChart3 /> Reports
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/audit-logs">
            <ScrollText /> Audit logs
          </Link>
        </Button>
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatCard label="Active brands" value={brands} icon={Tags} href="/global/brands" />
        <StatCard label="Active locations" value={locations} icon={MapPin} href="/global/locations" />
        <StatCard label="Active offices" value={offices} icon={Building2} href="/global/offices" />
        <StatCard label="Assigned admins" value={admins} icon={UserCheck} tone={unassigned.length ? "warning" : "success"} href="/global/admin-assignments" hint={unassigned.length ? `${unassigned.length} office(s) without one` : undefined} />
        <StatCard label="Active users" value={users} icon={Users} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Offices without an Admin" href="/global/offices?admin=none" linkLabel="All">
          {unassigned.length === 0 ? (
            <p className="flex items-center gap-2 py-4 text-sm text-emerald-700">
              <CheckCircle2 className="size-4" /> Every active office has an admin.
            </p>
          ) : (
            <ul className="divide-y">
              {unassigned.map((o) => (
                <ListRow
                  key={o.id}
                  primary={o.name}
                  secondary={o.location ? `${o.location.brand.name} · ${o.location.name}` : "No brand / location yet"}
                  right={o.location && <Link href={`/global/admin-assignments?office=${o.id}`} className="text-xs font-medium text-amber-700 hover:underline">Assign Admin</Link>}
                />
              ))}
            </ul>
          )}
        </SectionCard>
        <SectionCard title="Recent activity" href="/audit-logs">
          {recent.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">Nothing recorded yet.</p>
          ) : (
            <ul className="divide-y">
              {recent.map((l) => (
                <ListRow key={l.id} primary={l.description} secondary={[l.user?.name, l.office?.name, formatDateTime(l.createdAt)].filter(Boolean).join(" · ")} />
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </>
  );
}

// ─────────────────────────── Office admin ───────────────────────────

async function AdminDashboard({ user }) {
  const today = todayISO();
  const officeId = user.officeId;
  const [
    totalItems,
    attentionCount,
    totalAssets,
    availableAssets,
    assignedAssets,
    pendingCount,
    recentUsage,
    recentStock,
    recentAssignments,
    pending,
    lowStock,
    invCategories,
    assetCategories,
    activeItems,
  ] = await Promise.all([
    prisma.inventoryItem.count({ where: { officeId, isActive: true } }),
    prisma.inventoryItem.count({ where: { officeId, isActive: true, ...stockWhere("attention") } }),
    prisma.asset.count({ where: { officeId, isActive: true } }),
    prisma.asset.count({ where: { officeId, isActive: true, status: "AVAILABLE" } }),
    prisma.asset.count({ where: { officeId, isActive: true, status: "ASSIGNED" } }),
    prisma.meetingRoomBooking.count({ where: { officeId, status: "PENDING" } }),
    prisma.inventoryTransaction.findMany({ where: { officeId, type: "USAGE" }, include: { item: true, user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.inventoryTransaction.findMany({ where: { officeId, type: { in: ["STOCK_IN", "STOCK_OUT"] } }, include: { item: true }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.assetAssignment.findMany({ where: { asset: { officeId } }, include: { asset: true, user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.meetingRoomBooking.findMany({ where: { officeId, status: "PENDING" }, include: { user: { select: { name: true } } }, orderBy: [{ date: "asc" }, { startMinute: "asc" }], take: 4 }),
    prisma.inventoryItem.findMany({ where: { officeId, isActive: true, ...stockWhere("attention") }, include: { category: true }, orderBy: { quantity: "asc" }, take: 8 }),
    getInventoryCategories(officeId),
    getAssetCategories(officeId),
    prisma.inventoryItem.findMany({ where: { officeId, isActive: true }, include: { category: true }, orderBy: { name: "asc" } }),
  ]);
  const outCount = lowStock.filter((i) => Number(i.quantity) <= 0).length;

  return (
    <>
      <PageHeader title="Dashboard" description={`${user.office.name} — everything that needs your attention today.`} />

      <div className="mb-6 flex flex-wrap gap-2">
        <ItemFormDialog
          categories={invCategories.map((c) => ({ id: c.id, name: c.name }))}
          trigger={
            <Button>
              <Plus /> Add Inventory
            </Button>
          }
        />
        <AssetFormDialog
          categories={assetCategories}
          trigger={
            <Button variant="outline">
              <Laptop /> Add Asset
            </Button>
          }
        />
        <StockDialog
          mode="in"
          items={activeItems.map(serializeItem)}
          trigger={
            <Button variant="outline">
              <PackagePlus /> Add Stock
            </Button>
          }
        />
        <Button variant="outline" asChild>
          <Link href="/boardroom">
            <CalendarClock /> Meeting rooms
          </Link>
        </Button>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <StatCard label="Total Inventory Items" value={totalItems} icon={Package} href="/inventory" />
        <StatCard
          label="Low Stock Items"
          value={attentionCount}
          icon={AlertTriangle}
          tone={attentionCount ? "warning" : "success"}
          href="/inventory?stock=attention"
          hint={outCount ? `${outCount} out of stock` : undefined}
        />
        <StatCard label="Total Assets" value={totalAssets} icon={Laptop} href="/assets" />
        <StatCard label="Available Assets" value={availableAssets} icon={PackageCheck} tone="success" href="/assets?status=AVAILABLE" />
        <StatCard label="Assigned Assets" value={assignedAssets} icon={UserCheck} tone="info" href="/assets?status=ASSIGNED" />
        <StatCard label="Boardroom Requests" value={pendingCount} icon={CalendarClock} tone={pendingCount ? "warning" : "default"} href="/boardroom" hint="Pending" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Pending boardroom requests" href="/boardroom" className="lg:col-span-2">
          {pending.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">No requests waiting for approval.</p>
          ) : (
            <ul className="divide-y">
              {pending.map((p) => {
                const date = dbDateToISO(p.date);
                const when = `${formatDateOnly(date)}, ${timeRangeLabel(p.startMinute, p.endMinute)}`;
                return (
                  <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{p.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {p.user.name} · {when} · {p.attendees} attendees
                      </p>
                    </div>
                    <ReviewActions booking={{ id: p.id, title: p.title, userName: p.user.name, when }} canApprove={!isPastSlot(date, p.startMinute)} />
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Low stock alerts" href="/inventory?stock=attention">
          {lowStock.length === 0 ? (
            <p className="flex items-center gap-2 py-4 text-sm text-emerald-700">
              <CheckCircle2 className="size-4" /> All items are above their minimum level.
            </p>
          ) : (
            <ul className="divide-y">
              {lowStock.map((i) => (
                <ListRow
                  key={i.id}
                  primary={<Link href={`/inventory/${i.id}`} className="hover:underline">{i.name}</Link>}
                  secondary={`${i.category.name} · min ${fmtQty(i.minStockLevel)} ${i.unit}`}
                  right={
                    <div className="flex items-center gap-3">
                      <span className="tabular-nums">
                        {fmtQty(i.quantity)} {i.unit}
                      </span>
                      <StockBadge quantity={Number(i.quantity)} minStockLevel={Number(i.minStockLevel)} />
                    </div>
                  }
                />
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Recent inventory usage" href="/reports?type=usage">
          {recentUsage.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">No usage recorded yet.</p>
          ) : (
            <ul className="divide-y">
              {recentUsage.map((t) => (
                <ListRow
                  key={t.id}
                  primary={`${t.user.name} used ${fmtQty(t.quantity)} ${t.item.unit} ${t.item.name}`}
                  secondary={formatDateTime(t.createdAt)}
                />
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Recent stock transactions" href="/reports?type=stock-transactions">
          {recentStock.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">No stock movements yet.</p>
          ) : (
            <ul className="divide-y">
              {recentStock.map((t) => (
                <ListRow
                  key={t.id}
                  primary={t.item.name}
                  secondary={`${formatDateTime(t.createdAt)}${t.note ? ` · ${t.note}` : ""}`}
                  right={
                    <div className="flex items-center gap-3">
                      <span className={`tabular-nums font-medium ${t.type === "STOCK_IN" ? "text-emerald-700" : "text-red-700"}`}>
                        {t.type === "STOCK_IN" ? "+" : "−"}
                        {fmtQty(t.quantity)}
                      </span>
                      <TransactionBadge type={t.type} />
                    </div>
                  }
                />
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Recently assigned assets" href="/reports?type=asset-allocation">
          {recentAssignments.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">No assets assigned yet.</p>
          ) : (
            <ul className="divide-y">
              {recentAssignments.map((a) => (
                <ListRow
                  key={a.id}
                  primary={
                    <Link href={`/assets/${a.assetId}`} className="hover:underline">
                      {a.asset.name} <span className="font-mono text-xs text-muted-foreground">{a.asset.assetTag}</span>
                    </Link>
                  }
                  secondary={`${a.user.name} · ${formatDateOnly(a.assignedAt)}`}
                  right={a.returnedAt ? <span className="text-xs text-muted-foreground">Returned</span> : <span className="text-xs font-medium text-sky-700">With employee</span>}
                />
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </>
  );
}

// ─────────────────────────── Employee ───────────────────────────

function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: process.env.NEXT_PUBLIC_APP_TIMEZONE || "Asia/Kolkata" }).format(new Date()));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const INVENTORY_KEYS = ["inventory.view", "inventory.request", "inventory.create", "inventory.edit", "inventory.delete", "inventory.manage_stock"];
const ASSET_KEYS = ["assets.view", "assets.create", "assets.edit", "assets.delete", "assets.assign", "assets.unassign", "assets.transfer"];

async function EmployeeDashboard({ user }) {
  const today = todayISO();
  const canRequestItems = can(user, "inventory.request");
  const canBook = can(user, "meeting_rooms.request");
  const canReview = canAny(user, ["meeting_rooms.approve", "meeting_rooms.manage"]);
  const [usage, requests, assetCount, upcoming, pendingReview] = await Promise.all([
    canRequestItems ? prisma.inventoryTransaction.findMany({ where: { userId: user.id, type: "USAGE" }, include: { item: true }, orderBy: { createdAt: "desc" }, take: 5 }) : [],
    canBook ? prisma.meetingRoomBooking.findMany({ where: { userId: user.id, type: "MEETING" }, orderBy: { createdAt: "desc" }, take: 5 }) : [],
    prisma.assetAssignment.count({ where: { userId: user.id, returnedAt: null } }),
    canBook ? prisma.meetingRoomBooking.count({ where: { userId: user.id, status: "APPROVED", date: { gte: new Date(`${today}T00:00:00Z`) } } }) : 0,
    canReview ? prisma.meetingRoomBooking.count({ where: { officeId: user.officeId, status: "PENDING", type: "MEETING" } }) : 0,
  ]);

  const manageInventory = canAny(user, INVENTORY_KEYS.slice(2));
  const quick = [
    canAny(user, INVENTORY_KEYS) && { href: "/inventory", title: "Inventory", text: manageInventory ? "Items and stock" : canRequestItems ? "Record items you used" : "See what is in stock", icon: Package, tone: "bg-emerald-50 text-emerald-700" },
    canAny(user, ASSET_KEYS) && { href: "/assets", title: "Assets", text: "Office asset register", icon: Laptop, tone: "bg-sky-50 text-sky-700" },
    { href: "/my-assets", title: "My Assets", text: assetCount === 1 ? "1 asset assigned to you" : `${assetCount} assets assigned to you`, icon: Laptop, tone: "bg-sky-50 text-sky-700" },
    canReview && { href: "/boardroom", title: "Meeting room requests", text: pendingReview ? `${pendingReview} waiting for approval` : "No requests waiting", icon: CalendarClock, tone: "bg-amber-50 text-amber-700" },
    canBook && { href: "/boardroom/book", title: "Book a meeting room", text: upcoming ? `${upcoming} upcoming confirmed booking(s)` : "Request a meeting slot", icon: CalendarPlus, tone: "bg-amber-50 text-amber-700" },
    can(user, "employees.view") && { href: "/employees", title: "Employees", text: "People in your office", icon: Users, tone: "bg-zinc-100 text-zinc-700" },
    can(user, "reports.view") && { href: "/reports", title: "Reports", text: "Office reports", icon: BarChart3, tone: "bg-zinc-100 text-zinc-700" },
    { href: "/travel", title: "Travel Booking", text: "Coming soon", icon: Plane, tone: "bg-violet-50 text-violet-700" },
  ].filter(Boolean);

  return (
    <>
      <PageHeader title={`${greeting()}, ${user.name.split(" ")[0]}`} description="What would you like to do today?" />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {quick.map(({ href, title, text, icon: Icon, tone }) => (
          <Link key={href} href={href} className="group flex items-center gap-4 rounded-xl border bg-card p-5 transition-colors hover:border-zinc-300 hover:bg-zinc-50/50">
            <span className={`flex size-11 shrink-0 items-center justify-center rounded-lg ${tone}`}>
              <Icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{title}</span>
              <span className="block text-sm text-muted-foreground">{text}</span>
            </span>
            <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          </Link>
        ))}
      </div>

      {(canRequestItems || canBook) && <div className="grid gap-4 lg:grid-cols-2">
        {canRequestItems && <SectionCard title="My recent inventory usage" href="/inventory?tab=history">
          {usage.length === 0 ? (
            <EmptyState icon={PackageX} title="Nothing recorded yet" description="Use the Inventory page to record items you take." className="py-6" />
          ) : (
            <ul className="divide-y">
              {usage.map((t) => (
                <ListRow key={t.id} primary={t.item.name} secondary={formatDateTime(t.createdAt)} right={<span className="tabular-nums">{fmtQty(t.quantity)} {t.item.unit}</span>} />
              ))}
            </ul>
          )}
        </SectionCard>}
        {canBook && <SectionCard title="My recent meeting room requests" href="/my-requests">
          {requests.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No requests yet" description="Book a meeting room when you need one." className="py-6" />
          ) : (
            <ul className="divide-y">
              {requests.map((r) => (
                <ListRow
                  key={r.id}
                  primary={r.title}
                  secondary={`${formatDateOnly(r.date)}, ${timeRangeLabel(r.startMinute, r.endMinute)}`}
                  right={<BookingStatusBadge status={r.status} />}
                />
              ))}
            </ul>
          )}
        </SectionCard>}
      </div>}
    </>
  );
}
