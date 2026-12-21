import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { Brand } from "@/components/brand";
import { SetupForm } from "@/components/auth/setup-form";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const metadata = { title: "First-time setup" };

export default async function SetupPage() {
  const adminExists = (await prisma.user.count({ where: { systemRole: "SUPER_ADMIN" } })) > 0;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-md">
        <Brand className="mb-6 justify-center" />
        <Card>
          <CardContent className="p-6">
            {adminExists ? (
              <div className="flex flex-col items-center gap-3 py-4 text-center">
                <CheckCircle2 className="size-10 text-emerald-600" />
                <h1 className="text-lg font-semibold">Setup is complete</h1>
                <p className="text-sm text-muted-foreground">The Super Admin account already exists, so this page is now disabled. Brands, locations, offices and their admins are managed inside the app.</p>
                <Button asChild className="mt-2">
                  <Link href="/login">Go to sign in</Link>
                </Button>
              </div>
            ) : (
              <>
                <h1 className="text-lg font-semibold">First-time setup</h1>
                <p className="mb-5 mt-1 text-sm text-muted-foreground">
                  Create the Super Admin account. The Super Admin sets up brands, locations and offices and assigns an Admin to each office. This page works only once and requires the setup token from the server configuration.
                </p>
                <SetupForm />
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
