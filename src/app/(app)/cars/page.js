import { redirect } from "next/navigation";
import { FEATURES } from "@/lib/constants";
import { CalendarDays, Car, Clock, MapPin, Plus, Users } from "lucide-react";
import { requireOfficeAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { param } from "@/lib/utils";
import { dbDateToISO, isValidISODate, isoToDbDate, todayISO } from "@/lib/dates";
import { CAR_REQUEST_STATUS_LABEL } from "@/lib/constants";
import { carOptionsFor, serializeCarRequest } from "@/lib/cars";
import { PageHeader } from "@/components/common/page-header";
import { TabLinks } from "@/components/common/tab-links";
import { EmptyState } from "@/components/common/empty-state";
import { FilterBar } from "@/components/common/filter-bar";
import { CarRequestStatusBadge, CarStatusBadge } from "@/components/common/status-badges";
import { Pagination, PAGE_SIZE, pageFromParams } from "@/components/common/pagination";
import { CarFormDialog } from "@/components/cars/car-form-dialog";
import { CarRowActions } from "@/components/cars/car-row-actions";
import { AssignedTripActions, PendingCarActions } from "@/components/cars/car-request-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Cars" };

const include = { car: true, user: { select: { name: true, phone: true, department: true } } };

/** Active cars + every assigned trip on the given dates, for the "which car is free" check. */
async function availabilityData(officeId, dates) {
    const [cars, trips] = await Promise.all([
        prisma.car.findMany({ where: { officeId, isActive: true }, orderBy: { name: "asc" } }),
        dates.length
            ? prisma.carRequest.findMany({
                where: { officeId, status: "ASSIGNED", date: { in: [...new Set(dates)].map(isoToDbDate) } },
                include: { user: { select: { name: true } } },
            })
            : [],
    ]);
    return {
        cars,
        trips: trips.map((t) => ({ id: t.id, carId: t.carId, date: dbDateToISO(t.date), startMinute: t.startMinute, endMinute: t.endMinute, userName: t.user.name })),
    };
}

export default async function CarsPage({ searchParams }) {
    if (!FEATURES.travel) redirect("/travel");
    const user = await requireOfficeAdmin();
    const sp = await searchParams;
    const tab = ["requests", "trips", "fleet"].includes(param(sp, "tab")) ? param(sp, "tab") : "requests";
    const officeId = user.officeId;
    const [pendingCount, upcomingCount, carCount] = await Promise.all([
        prisma.carRequest.count({ where: { officeId, status: "PENDING" } }),
        prisma.carRequest.count({ where: { officeId, status: "ASSIGNED" } }),
        prisma.car.count({ where: { officeId, isActive: true } }),
    ]);

    return (
        <>
            <PageHeader
                title="Cars"
                description="Car requests from employees, assigned trips and your fleet."
                actions={
                    <CarFormDialog
                        trigger={
                            <Button>
                                <Plus /> Add Car
                            </Button>
                        }
                    />
                }
            />
            <TabLinks
                active={tab}
                tabs={[
                    { value: "requests", label: "Pending requests", href: "/cars", count: pendingCount, countTone: pendingCount ? "warning" : undefined },
                    { value: "trips", label: "Trips", href: "/cars?tab=trips", count: upcomingCount },
                    { value: "fleet", label: "Fleet", href: "/cars?tab=fleet", count: carCount },
                ]}
            />
            {tab === "requests" && <PendingRequests user={user} />}
            {tab === "trips" && <Trips user={user} sp={sp} />}
            {tab === "fleet" && <Fleet user={user} sp={sp} />}
        </>
    );
}

function TripMeta({ r }) {
    return (
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
                <CalendarDays className="size-3.5" />
                {r.dateLabel}
            </span>
            <span className="flex items-center gap-1.5">
                <Clock className="size-3.5" />
                {r.timeLabel}
            </span>
            <span className="flex items-center gap-1.5">
                <Users className="size-3.5" />
                {r.passengers} passenger{r.passengers === 1 ? "" : "s"}
            </span>
            <span className="flex items-center gap-1.5">
                <MapPin className="size-3.5" />
                {r.pickupLocation} → {r.dropLocation}
            </span>
        </div>
    );
}

async function PendingRequests({ user }) {
    const rows = await prisma.carRequest.findMany({
        where: { officeId: user.officeId, status: "PENDING" },
        include,
        orderBy: [{ date: "asc" }, { startMinute: "asc" }],
    });
    if (rows.length === 0) {
        return (
            <Card>
                <EmptyState icon={Car} title="No pending car requests" description="Requests from employees will appear here." />
            </Card>
        );
    }
    const requests = rows.map((r) => serializeCarRequest(r, user.office.name));
    const { cars, trips } = await availabilityData(user.officeId, requests.map((r) => r.date));

    return (
        <div className="grid gap-3">
            {requests.map((r) => {
                const options = carOptionsFor(r, cars, trips);
                const free = options.filter((o) => o.available).length;
                return (
                    <Card key={r.id}>
                        <CardContent className="flex flex-col gap-4 py-4 md:flex-row md:items-center">
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <p className="font-semibold">{r.purpose}</p>
                                    {r.past ? <Badge variant="neutral">Time passed</Badge> : free === 0 ? <Badge variant="danger">No car free</Badge> : <Badge variant="success">{free} car{free === 1 ? "" : "s"} free</Badge>}
                                </div>
                                <TripMeta r={r} />
                                <p className="mt-1.5 text-sm">
                                    <span className="font-medium">{r.userName}</span>
                                    {r.userDepartment && <span className="text-muted-foreground"> · {r.userDepartment}</span>}
                                    <span className="text-muted-foreground"> · requested {r.createdAt}</span>
                                    {!r.userPhone && <span className="text-amber-700"> · no WhatsApp number</span>}
                                </p>
                                {r.notes && <p className="mt-1.5 text-sm text-muted-foreground">“{r.notes}”</p>}
                            </div>
                            <PendingCarActions request={r} carOptions={options} />
                        </CardContent>
                    </Card>
                );
            })}
        </div>
    );
}

async function Trips({ user, sp }) {
    const officeId = user.officeId;
    const today = todayISO();
    const status = CAR_REQUEST_STATUS_LABEL[param(sp, "status")] ? param(sp, "status") : "";
    const when = param(sp, "when") || "upcoming";
    const q = param(sp, "q").trim();
    const from = param(sp, "from");
    const to = param(sp, "to");
    const page = pageFromParams(sp);

    const where = {
        officeId,
        status: status || (when === "upcoming" ? "ASSIGNED" : { not: "PENDING" }),
        ...(when === "upcoming" ? { date: { gte: isoToDbDate(today) } } : when === "past" ? { date: { lt: isoToDbDate(today) } } : {}),
        ...(isValidISODate(from) || isValidISODate(to)
            ? { date: { ...(isValidISODate(from) ? { gte: isoToDbDate(from) } : {}), ...(isValidISODate(to) ? { lte: isoToDbDate(to) } : {}) } }
            : {}),
        ...(q
            ? {
                OR: [
                    { user: { name: { contains: q, mode: "insensitive" } } },
                    { car: { name: { contains: q, mode: "insensitive" } } },
                    { car: { registrationNumber: { contains: q, mode: "insensitive" } } },
                    { driverName: { contains: q, mode: "insensitive" } },
                    { pickupLocation: { contains: q, mode: "insensitive" } },
                    { dropLocation: { contains: q, mode: "insensitive" } },
                ],
            }
            : {}),
    };
    const [rows, total] = await Promise.all([
        prisma.carRequest.findMany({
            where,
            include,
            orderBy: when === "past" ? [{ date: "desc" }, { startMinute: "desc" }] : [{ date: "asc" }, { startMinute: "asc" }],
            skip: (page - 1) * PAGE_SIZE,
            take: PAGE_SIZE,
        }),
        prisma.carRequest.count({ where }),
    ]);
    const trips = rows.map((r) => serializeCarRequest(r, user.office.name));
    const assigned = trips.filter((t) => t.status === "ASSIGNED");
    const avail = assigned.length ? await availabilityData(officeId, assigned.map((t) => t.date)) : { cars: [], trips: [] };

    return (
        <Card>
            <div className="border-b p-3">
                <FilterBar
                    placeholder="Search employee, car, driver, place…"
                    dateRange
                    filters={[
                        { name: "when", label: "Upcoming", options: [{ value: "past", label: "Past" }, { value: "all", label: "All dates" }] },
                        { name: "status", label: when === "upcoming" ? "Assigned" : "All outcomes", options: ["ASSIGNED", "COMPLETED", "CANCELLED", "REJECTED"].map((s) => ({ value: s, label: CAR_REQUEST_STATUS_LABEL[s] })) },
                    ]}
                />
            </div>
            {trips.length === 0 ? (
                <EmptyState icon={Car} title="No trips found" description={when === "upcoming" ? "Assigned upcoming trips will appear here." : undefined} />
            ) : (
                <>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date & time</TableHead>
                                <TableHead>Employee & route</TableHead>
                                <TableHead className="hidden md:table-cell">Car & driver</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">
                                    <span className="sr-only">Actions</span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {trips.map((t) => (
                                <TableRow key={t.id}>
                                    <TableCell className="whitespace-nowrap">
                                        <p className="font-medium">{t.dateLabel}</p>
                                        <p className="text-xs text-muted-foreground">{t.timeLabel}</p>
                                    </TableCell>
                                    <TableCell>
                                        <p className="font-medium">{t.userName}</p>
                                        <p className="max-w-xs truncate text-xs text-muted-foreground">
                                            {t.pickupLocation} → {t.dropLocation} · {t.passengers} pax
                                        </p>
                                    </TableCell>
                                    <TableCell className="hidden md:table-cell">
                                        {t.carName ? (
                                            <>
                                                <p className="font-medium">{t.carName}</p>
                                                <p className="text-xs text-muted-foreground">
                                                    {t.registrationNumber}
                                                    {t.driverName ? ` · ${t.driverName}${t.driverPhone ? ` (${t.driverPhone})` : ""}` : " · no driver"}
                                                </p>
                                            </>
                                        ) : (
                                            <span className="text-muted-foreground">—</span>
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        <CarRequestStatusBadge status={t.status} />
                                        {t.status === "ASSIGNED" && (
                                            <p className={`mt-1 text-xs ${t.whatsappSentAt ? "text-emerald-700" : "text-amber-700"}`}>{t.whatsappSentAt ? `WhatsApp sent ${t.whatsappSentAt}` : "WhatsApp not sent"}</p>
                                        )}
                                        {(t.rejectionReason || t.cancellationReason) && <p className="mt-1 max-w-[14rem] text-xs text-muted-foreground">{t.rejectionReason || t.cancellationReason}</p>}
                                    </TableCell>
                                    <TableCell className="text-right">{t.status === "ASSIGNED" && <AssignedTripActions request={t} carOptions={carOptionsFor(t, avail.cars, avail.trips)} />}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    <Pagination page={page} total={total} basePath="/cars" params={{ tab: "trips", status, when: param(sp, "when"), q, from, to }} />
                </>
            )}
        </Card>
    );
}

async function Fleet({ user, sp }) {
    const archived = param(sp, "show") === "archived";
    const today = todayISO();
    const cars = await prisma.car.findMany({
        where: { officeId: user.officeId, isActive: !archived },
        orderBy: { name: "asc" },
        include: {
            trips: {
                where: { status: "ASSIGNED", date: { gte: isoToDbDate(today) } },
                orderBy: [{ date: "asc" }, { startMinute: "asc" }],
                take: 1,
                include: { user: { select: { name: true } } },
            },
            _count: { select: { trips: { where: { status: "COMPLETED" } } } },
        },
    });

    return (
        <Card>
            <div className="flex items-center justify-between border-b p-3 text-sm">
                <span className="text-muted-foreground">{archived ? "Archived cars" : "Active cars"}</span>
                <Button variant="ghost" size="sm" asChild>
                    <a href={archived ? "/cars?tab=fleet" : "/cars?tab=fleet&show=archived"}>{archived ? "Show active" : "Show archived"}</a>
                </Button>
            </div>
            {cars.length === 0 ? (
                <EmptyState icon={Car} title={archived ? "No archived cars" : "No cars yet"} description={archived ? undefined : "Add the cars your office can assign to employees."} />
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Car</TableHead>
                            <TableHead className="hidden sm:table-cell">Seats</TableHead>
                            <TableHead className="hidden md:table-cell">Default driver</TableHead>
                            <TableHead className="hidden lg:table-cell">Next trip</TableHead>
                            <TableHead className="hidden lg:table-cell">Trips done</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">
                                <span className="sr-only">Actions</span>
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {cars.map((c) => {
                            const next = c.trips[0] ? serializeCarRequest({ ...c.trips[0], car: c }, user.office.name) : null;
                            return (
                                <TableRow key={c.id}>
                                    <TableCell>
                                        <p className="font-medium">{c.name}</p>
                                        <p className="font-mono text-xs text-muted-foreground">
                                            {c.registrationNumber}
                                            <span className="font-sans">{[c.color, c.fuelType].filter(Boolean).length ? ` · ${[c.color, c.fuelType].filter(Boolean).join(", ")}` : ""}</span>
                                        </p>
                                    </TableCell>
                                    <TableCell className="hidden tabular-nums sm:table-cell">{c.seats}</TableCell>
                                    <TableCell className="hidden text-muted-foreground md:table-cell">{c.defaultDriverName ? `${c.defaultDriverName}${c.defaultDriverPhone ? ` · ${c.defaultDriverPhone}` : ""}` : "—"}</TableCell>
                                    <TableCell className="hidden text-sm lg:table-cell">{next ? `${next.dateLabel}, ${next.timeLabel} · ${next.userName}` : <span className="text-muted-foreground">Free</span>}</TableCell>
                                    <TableCell className="hidden tabular-nums lg:table-cell">{c._count.trips}</TableCell>
                                    <TableCell>
                                        <CarStatusBadge status={c.status} isActive={c.isActive} />
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <CarRowActions
                                            car={{
                                                id: c.id,
                                                name: c.name,
                                                registrationNumber: c.registrationNumber,
                                                color: c.color,
                                                seats: c.seats,
                                                fuelType: c.fuelType,
                                                defaultDriverName: c.defaultDriverName,
                                                defaultDriverPhone: c.defaultDriverPhone,
                                                status: c.status,
                                                notes: c.notes,
                                                isActive: c.isActive,
                                            }}
                                        />
                                    </TableCell>
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
            )}
        </Card>
    );
}
