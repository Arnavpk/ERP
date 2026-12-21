import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Brand } from "@/components/brand";
import { LoginForm } from "@/components/auth/login-form";
import { Card, CardContent } from "@/components/ui/card";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }) {
  const sp = await searchParams;
  if (await getCurrentUser()) redirect("/dashboard");
  const adminExists = (await prisma.user.count({ where: { systemRole: "SUPER_ADMIN" } })) > 0;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-sm">
        <Brand className="mb-6 justify-center" />
        <Card>
          <CardContent className="p-6">
            <h1 className="text-lg font-semibold">Sign in</h1>
            <p className="mb-5 mt-1 text-sm text-muted-foreground">Use the email and password given to you by the office admin.</p>
            <LoginForm next={typeof sp?.next === "string" ? sp.next : ""} />
          </CardContent>
        </Card>
        {!adminExists && (
          <p className="mt-4 text-center text-sm text-muted-foreground">
            First time here?{" "}
            <Link href="/setup" className="font-medium text-foreground underline underline-offset-4">
              Set up the admin account
            </Link>
          </p>
        )}
        <p className="mt-6 text-center text-xs text-muted-foreground">Forgot your password? Ask the office admin to reset it.</p>
      </div>
    </main>
  );
}
