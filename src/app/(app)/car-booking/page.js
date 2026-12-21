import { redirect } from "next/navigation";
import { FEATURES } from "@/lib/constants";
import { Car, Phone } from "lucide-react";
import { requireOfficeMember } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { addDaysISO, nowMinutes, todayISO } from "@/lib/dates";
import { CAR_MAX_DAYS_AHEAD, serializeCarRequest } from "@/lib/cars";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { CarRequestStatusBadge } from "@/components/common/status-badges";
import { CarRequestForm } from "@/components/cars/car-request-form";
import { CancelMyCarRequest } from "@/components/cars/cancel-my-request";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Car Booking" };

export default async function CarBookingPage() {
    if (!FEATURES.travel) redirect("/travel");
    const user = await requireOfficeMember();
    const today = todayISO();
    // Always scoped to the signed-in employee.
    const [me, rows] = await Promise.all([
        prisma.user.findUnique({ where: { id: user.id }, select: { phone: true } }),
        prisma.carRequest.findMany({ where: { userId: user.id }, include: { car: true }, orderBy: [{ date: "desc" }, { startMinute: "desc" }], take: 30 }),
    ]);
    const requests = rows.map((r) => serializeCarRequest(r, user.office.name));
    const defaultStart = Math.min(Math.ceil((nowMinutes() + 60) / 30) * 30, 23 * 60);

    return (
        <>
            <PageHeader title="Car booking" description="Request an office car. The admin assigns a car and driver and sends you the details on WhatsApp." />
            <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
                <Card className="h-fit">
                    <CardHeader>
                        <CardTitle>Request a car</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <CarRequestForm today={today} maxDate={addDaysISO(today, CAR_MAX_DAYS_AHEAD)} defaultStart={defaultStart} hasPhone={!!me.phone} />
                    </CardContent>
                </Card>

                <div className="grid h-fit gap-3">
                    <h2 className="font-semibold">My car requests</h2>
                    {requests.length === 0 ? (
                        <Card>
                            <EmptyState icon={Car} title="No car requests yet" description="Your requests and assigned cars will appear here." />
                        </Card>
                    ) : (
                        requests.map((r) => (
                            <Card key={r.id} className={r.past && r.status !== "PENDING" ? "opacity-75" : undefined}>
                                <CardContent className="grid gap-3 py-4">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div>
                                            <p className="font-medium">
                                                {r.dateLabel} · {r.timeLabel}
                                            </p>
                                            <p className="text-sm text-muted-foreground">
                                                {r.pickupLocation} → {r.dropLocation} · {r.passengers} passenger{r.passengers === 1 ? "" : "s"}
                                            </p>
                                            <p className="text-xs text-muted-foreground">{r.purpose}</p>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <CarRequestStatusBadge status={r.status} />
                                            {["PENDING", "ASSIGNED"].includes(r.status) && !r.past && <CancelMyCarRequest requestId={r.id} assigned={r.status === "ASSIGNED"} />}
                                        </div>
                                    </div>
                                    {r.status === "ASSIGNED" && (
                                        <div className="grid gap-1 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-sm">
                                            <p className="font-semibold">
                                                {r.carName} <span className="font-mono text-xs font-normal">{r.registrationNumber}</span>
                                                {r.carColor && <span className="text-xs font-normal text-muted-foreground"> · {r.carColor}</span>}
                                            </p>
                                            {r.driverName ? (
                                                <p className="flex flex-wrap items-center gap-2">
                                                    Driver: {r.driverName}
                                                    {r.driverPhone && (
                                                        <a href={`tel:${r.driverPhone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1 font-medium text-emerald-800 underline underline-offset-2">
                                                            <Phone className="size-3.5" /> {r.driverPhone}
                                                        </a>
                                                    )}
                                                </p>
                                            ) : (
                                                <p className="text-muted-foreground">No driver — self-drive</p>
                                            )}
                                            {r.adminNote && <p className="text-muted-foreground">Note: {r.adminNote}</p>}
                                        </div>
                                    )}
                                    {r.status === "PENDING" && <p className="text-sm text-muted-foreground">Waiting for the admin to assign a car.</p>}
                                    {(r.rejectionReason || r.cancellationReason) && <p className="text-sm text-muted-foreground">{r.rejectionReason ? `Reason: ${r.rejectionReason}` : r.cancellationReason}</p>}
                                </CardContent>
                            </Card>
                        ))
                    )}
                </div>
            </div>
        </>
    );
}
