import { Car, CircleDollarSign, ClipboardCheck, Plane, UserRound, Route } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent } from "@/components/ui/card";

export const metadata = { title: "Travel Booking" };

const PLANNED = [
  { icon: Route, title: "Travel requests", text: "Request business travel with dates, destination and purpose." },
  { icon: Car, title: "Cab bookings", text: "Book office cars or cabs for local trips." },
  { icon: UserRound, title: "Driver allocation", text: "Assign drivers and share trip details on WhatsApp." },
  { icon: ClipboardCheck, title: "Approvals", text: "Route requests to the right approver." },
  { icon: CircleDollarSign, title: "Expenses", text: "Record and settle travel expenses." },
];

// Phase 2. Existing car and trip records are kept and will appear here when the module launches.
export default async function TravelPage() {
  await requireUser();
  return (
    <>
      <PageHeader title="Travel Booking" description="Coming soon." />
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-violet-50 text-violet-700">
            <Plane className="size-6" />
          </span>
          <p className="text-lg font-semibold">Travel Booking is on its way</p>
          <p className="max-w-md text-sm text-muted-foreground">
            This module is planned for the next phase. Until then, please arrange travel with your office admin.
          </p>
        </CardContent>
      </Card>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {PLANNED.map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex items-start gap-3 rounded-xl border bg-card p-4 opacity-80">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Icon className="size-4" />
            </span>
            <span>
              <span className="block text-sm font-medium">{title}</span>
              <span className="block text-sm text-muted-foreground">{text}</span>
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
