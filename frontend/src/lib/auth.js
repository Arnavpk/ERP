import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { hydrateAccess, isSuperAdmin } from "@oms/shared/access.mjs";
import { getJson } from "./api";

export * from "@oms/shared/access.mjs";

/**
 * The signed-in user as the backend resolved it (role, office, permissions), once per request.
 * Used to decide what to show; the backend checks every view and action again on its own.
 */
export const getCurrentUser = cache(async () => {
  const data = await getJson("/api/auth/me");
  return hydrateAccess(data?.user ?? null);
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireSuperAdmin() {
  const user = await requireUser();
  if (!isSuperAdmin(user)) redirect("/dashboard?denied=1");
  return user;
}
