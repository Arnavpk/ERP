import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requireOfficeAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ASSET_GROUP_LABEL } from "@/lib/constants";
import { TZ } from "@/lib/dates";
import { PageHeader } from "@/components/common/page-header";
import { PasswordForm, ProfileForm } from "@/components/settings/forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const session = await requireOfficeAdmin();
  const [user, invCats, assetCats, rooms] = await Promise.all([
    prisma.user.findUnique({ where: { id: session.id } }),
    prisma.inventoryCategory.findMany({ where: { officeId: session.officeId }, orderBy: { sortOrder: "asc" }, include: { _count: { select: { items: { where: { isActive: true, officeId: session.officeId } } } } } }),
    prisma.assetCategory.findMany({ where: { officeId: session.officeId }, orderBy: { sortOrder: "asc" }, include: { _count: { select: { assets: { where: { isActive: true, officeId: session.officeId } } } } } }),
    prisma.meetingRoom.findMany({ where: { officeId: session.officeId }, orderBy: { capacity: "asc" } }),
  ]);

  return (
    <>
      <PageHeader title="Settings" description={`${session.office.name}: your account, categories and meeting rooms.`} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Admin profile</CardTitle>
            <CardDescription>The email you use to sign in.</CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileForm user={{ name: user.name, email: user.email, phone: user.phone }} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Change password</CardTitle>
            <CardDescription>
              Forgot it? The Super Admin can reset it from Admin management.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PasswordForm />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Inventory categories</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            {invCats.map((c) => (
              <Link key={c.id} href={`/inventory?category=${c.code}`} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm hover:bg-accent">
                <span className="font-medium">{c.name}</span>
                <span className="text-muted-foreground">{c._count.items} items</span>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Asset categories</CardTitle>
            <CardDescription>“Location only” categories are tracked by where they are, not assigned to people.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {["GENERAL", "IT"].map((g) => (
              <div key={g}>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{ASSET_GROUP_LABEL[g]}</p>
                <div className="flex flex-wrap gap-2">
                  {assetCats
                    .filter((c) => c.group === g)
                    .map((c) => (
                      <span key={c.id} className="flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm">
                        {c.name}
                        <span className="text-xs text-muted-foreground">{c._count.assets}</span>
                        {!c.assignable && <Badge variant="neutral">Location only</Badge>}
                      </span>
                    ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Meeting rooms</CardTitle>
            <CardDescription>
              {rooms.length} room(s): {rooms.map((r) => `${r.name} (${r.capacity})`).join(", ") || "none yet"} · Time zone {TZ}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link href="/meeting-rooms">
                Room configuration <ArrowRight />
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/inventory/categories">Inventory categories</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/assets/categories">Asset categories</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
