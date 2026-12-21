import Link from "next/link";
import { AlertTriangle, Bell, CheckCircle2, Info, XCircle } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { Pagination, PAGE_SIZE, pageFromParams } from "@/components/common/pagination";
import { MarkAllReadButton } from "@/components/layout/mark-all-read";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Notifications" };

const ICON = {
  SUCCESS: [CheckCircle2, "text-emerald-600"],
  INFO: [Info, "text-sky-600"],
  WARNING: [AlertTriangle, "text-amber-600"],
  ERROR: [XCircle, "text-red-600"],
};

export default async function NotificationsPage({ searchParams }) {
  const user = await requireUser();
  const page = pageFromParams(await searchParams);
  const [items, total, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.notification.count({ where: { userId: user.id } }),
    prisma.notification.count({ where: { userId: user.id, isRead: false } }),
  ]);

  return (
    <>
      <PageHeader title="Notifications" description={unread ? `${unread} unread` : "You’re all caught up."} actions={unread > 0 && <MarkAllReadButton />} />
      <Card>
        {items.length === 0 ? (
          <EmptyState icon={Bell} title="No notifications yet" />
        ) : (
          <>
            <ul className="divide-y">
              {items.map((n) => {
                const [Icon, color] = ICON[n.type] || ICON.INFO;
                const body = (
                  <div className={cn("flex gap-3 px-4 py-3", !n.isRead && "bg-sky-50/50")}>
                    <Icon className={cn("mt-0.5 size-4 shrink-0", color)} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm font-medium">
                        {n.title}
                        {!n.isRead && <span className="size-1.5 rounded-full bg-sky-600" />}
                      </p>
                      <p className="text-sm text-muted-foreground">{n.message}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p>
                    </div>
                  </div>
                );
                return <li key={n.id}>{n.link ? <Link href={n.link} className="block hover:bg-accent/60">{body}</Link> : body}</li>;
              })}
            </ul>
            <Pagination page={page} total={total} basePath="/notifications" />
          </>
        )}
      </Card>
    </>
  );
}
