import { accessLabel, isSuperAdmin, isOfficeAdmin, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/dates";
import { PageHeader } from "@/components/common/page-header";
import { PasswordForm, ProfileForm } from "@/components/settings/forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const session = await requireUser();
  const user = await prisma.user.findUnique({ where: { id: session.id } });
  const rows = [
    ["Name", user.name],
    ["Email", user.email],
    ...(session.office
      ? [["Office", [session.office.location?.brand.name, session.office.location?.name, session.office.name].filter(Boolean).join(" · ")]]
      : []),
    ["Access", accessLabel(session)],
    ["Department", user.department || "—"],
    ["Phone", user.phone || "—"],
    ["Member since", formatDate(user.createdAt)],
  ];

  return (
    <>
      <PageHeader title="Account" description="Your profile and password." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
            <CardDescription>{isOfficeAdmin(session) ? "Edit your email and phone in Settings." : isSuperAdmin(session) ? "Edit your email and phone below." : "Ask your office admin to update these details."}</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3">
              {rows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b pb-2 text-sm last:border-0">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        {isSuperAdmin(session) && (
          <Card>
            <CardHeader>
              <CardTitle>Edit profile</CardTitle>
              <CardDescription>The email you use to sign in.</CardDescription>
            </CardHeader>
            <CardContent>
              <ProfileForm user={{ name: user.name, email: user.email, phone: user.phone }} />
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Change password</CardTitle>
            <CardDescription>You’ll stay signed in here; other devices are signed out.</CardDescription>
          </CardHeader>
          <CardContent>
            <PasswordForm />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
