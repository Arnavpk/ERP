"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, CheckCheck, CheckCircle2, Info, AlertTriangle, XCircle } from "lucide-react";
import { markAllNotificationsReadAction, markNotificationReadAction } from "@/actions/notifications";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export const TYPE_ICON = {
  SUCCESS: { icon: CheckCircle2, className: "text-emerald-600" },
  INFO: { icon: Info, className: "text-sky-600" },
  WARNING: { icon: AlertTriangle, className: "text-amber-600" },
  ERROR: { icon: XCircle, className: "text-red-600" },
};

export function NotificationBell() {
  const [data, setData] = useState({ unread: 0, items: [] });
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.status === 401) return router.refresh();
      if (res.ok) setData(await res.json());
    } catch {
      /* offline — try again on the next tick */
    }
  }, [router]);

  // Refresh on navigation and every 30 seconds.
  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load, pathname]);

  async function openItem(n) {
    setOpen(false);
    if (!n.isRead) await markNotificationReadAction(n.id);
    if (n.link) router.push(n.link);
    load();
  }

  async function markAll() {
    await markAllNotificationsReadAction();
    load();
  }

  return (
    <DropdownMenu open={open} onOpenChange={(o) => { setOpen(o); if (o) load(); }}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="relative" aria-label={`Notifications (${data.unread} unread)`}>
          <Bell />
          {data.unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
              {data.unread > 9 ? "9+" : data.unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between border-b px-3 py-2.5">
          <span className="text-sm font-semibold">Notifications</span>
          {data.unread > 0 && (
            <button onClick={markAll} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              <CheckCheck className="size-3.5" /> Mark all read
            </button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {data.items.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">You’re all caught up.</p>
          ) : (
            data.items.map((n) => {
              const { icon: Icon, className } = TYPE_ICON[n.type] || TYPE_ICON.INFO;
              return (
                <button
                  key={n.id}
                  onClick={() => openItem(n)}
                  className={cn("flex w-full gap-3 border-b px-3 py-2.5 text-left last:border-0 hover:bg-accent", !n.isRead && "bg-sky-50/50")}
                >
                  <Icon className={cn("mt-0.5 size-4 shrink-0", className)} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      {n.title}
                      {!n.isRead && <span className="size-1.5 rounded-full bg-sky-600" />}
                    </span>
                    <span className="block text-xs text-muted-foreground">{n.message}</span>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground/80">{n.time}</span>
                  </span>
                </button>
              );
            })
          )}
        </div>
        <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t px-3 py-2 text-center text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground">
          View all notifications
        </Link>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
